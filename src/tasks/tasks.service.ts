import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PlaceStatus, TaskStatus } from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { PlaceRepository } from '../places/repositories/place.repository';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TaskRepository, type TaskDetail } from './repositories/task.repository';

export interface TaskResponse {
  task_id: string;
  title: string;
  subtitle: string | null;
  cover: string | null;
  description: string | null;
  category: string;
  task_type: TaskDetail['taskType'];
  difficulty: TaskDetail['difficulty'];
  age_min: number | null;
  age_max: number | null;
  estimated_duration: number | null;
  place: { place_id: string; name: string } | null;
  equipment_list: string[];
  reservation_info: string | null;
  status: TaskDetail['status'];
  questions: Array<{
    task_question_id: string;
    question: string;
    description: string | null;
    question_type: TaskDetail['questions'][number]['questionType'];
    sort: number;
    required: boolean;
  }>;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class TasksService {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly placeRepository: PlaceRepository,
  ) {}

  async createTask(dto: CreateTaskDto): Promise<TaskResponse> {
    this.assertAgeRange(dto.age_min, dto.age_max);
    this.assertQuestionSorts(dto.questions?.map((question) => question.sort));

    const place = dto.place_id
      ? await this.requireActivePlace(dto.place_id, dto.status ?? TaskStatus.DRAFT)
      : null;
    const task = await this.taskRepository.create({
      taskId: await this.generateTaskId(),
      title: dto.title,
      category: dto.category,
      taskType: dto.task_type,
      ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle || null } : {}),
      ...(dto.cover !== undefined ? { cover: dto.cover || null } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.difficulty !== undefined ? { difficulty: dto.difficulty } : {}),
      ...(dto.age_min !== undefined ? { ageMin: dto.age_min } : {}),
      ...(dto.age_max !== undefined ? { ageMax: dto.age_max } : {}),
      ...(dto.estimated_duration !== undefined
        ? { estimatedDuration: dto.estimated_duration }
        : {}),
      ...(dto.equipment_list !== undefined ? { equipmentList: dto.equipment_list } : {}),
      ...(dto.reservation_info !== undefined
        ? { reservationInfo: dto.reservation_info || null }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(place ? { place: { connect: { id: place.id } } } : {}),
      ...(dto.questions
        ? {
            questions: {
              create: dto.questions.map((question) => ({
                question: question.question,
                description: question.description || null,
                questionType: question.question_type,
                sort: question.sort,
                required: question.required ?? false,
              })),
            },
          }
        : {}),
    });

    return this.toResponse(task);
  }

  async listTasks(query: ListTasksQueryDto): Promise<TaskResponse[]> {
    const tasks = await this.taskRepository.listPublished(query);
    return tasks.map((task) => this.toResponse(task));
  }

  async getTask(taskId: string): Promise<TaskResponse> {
    const task = await this.requirePublishedTask(taskId);
    return this.toResponse(task);
  }

  async updateTask(taskId: string, dto: UpdateTaskDto): Promise<TaskResponse> {
    const task = await this.requireActiveTask(taskId);
    const targetAgeMin = dto.age_min ?? task.ageMin ?? undefined;
    const targetAgeMax = dto.age_max ?? task.ageMax ?? undefined;
    this.assertAgeRange(targetAgeMin, targetAgeMax);

    const targetStatus = dto.status ?? task.status;
    const place =
      dto.place_id !== undefined
        ? await this.requireActivePlace(dto.place_id, targetStatus)
        : task.place;
    if (targetStatus === TaskStatus.PUBLISHED && place && place.status !== PlaceStatus.PUBLISHED) {
      throw new BadRequestException('已发布任务只能关联已发布地点');
    }

    const data = {
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.task_type !== undefined ? { taskType: dto.task_type } : {}),
      ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle || null } : {}),
      ...(dto.cover !== undefined ? { cover: dto.cover || null } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.difficulty !== undefined ? { difficulty: dto.difficulty } : {}),
      ...(dto.age_min !== undefined ? { ageMin: dto.age_min } : {}),
      ...(dto.age_max !== undefined ? { ageMax: dto.age_max } : {}),
      ...(dto.estimated_duration !== undefined
        ? { estimatedDuration: dto.estimated_duration }
        : {}),
      ...(dto.equipment_list !== undefined ? { equipmentList: dto.equipment_list } : {}),
      ...(dto.reservation_info !== undefined
        ? { reservationInfo: dto.reservation_info || null }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.place_id !== undefined && place ? { place: { connect: { id: place.id } } } : {}),
    };
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }

    const updatedTask = await this.taskRepository.update(task.id, data);
    return this.toResponse(updatedTask);
  }

  async requirePublishedTask(taskId: string): Promise<TaskDetail> {
    const task = await this.taskRepository.findPublishedByTaskId(taskId);
    if (!task) {
      throw new NotFoundException('探索任务不存在、未发布或关联地点不可用');
    }

    return task;
  }

  private async requireActiveTask(taskId: string): Promise<TaskDetail> {
    const task = await this.taskRepository.findActiveByTaskId(taskId);
    if (!task) {
      throw new NotFoundException('探索任务不存在或已删除');
    }

    return task;
  }

  private async requireActivePlace(placeId: string, targetStatus: TaskStatus) {
    const place = await this.placeRepository.findActiveByPlaceId(placeId);
    if (!place) {
      throw new NotFoundException('关联地点不存在或已删除');
    }

    if (targetStatus === TaskStatus.PUBLISHED && place.status !== PlaceStatus.PUBLISHED) {
      throw new BadRequestException('已发布任务只能关联已发布地点');
    }

    return place;
  }

  private assertAgeRange(ageMin?: number, ageMax?: number): void {
    if (ageMin !== undefined && ageMax !== undefined && ageMin > ageMax) {
      throw new BadRequestException('最小适龄年龄不能大于最大适龄年龄');
    }
  }

  private assertQuestionSorts(sorts?: number[]): void {
    if (!sorts || new Set(sorts).size === sorts.length) {
      return;
    }

    throw new BadRequestException('同一任务的问题排序值不能重复');
  }

  private async generateTaskId(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const taskId = generatePublicId('task');
      if (!(await this.taskRepository.findActiveByTaskId(taskId))) {
        return taskId;
      }
    }

    throw new ConflictException('任务公开标识生成冲突，请重试');
  }

  private toResponse(task: TaskDetail): TaskResponse {
    return {
      task_id: task.taskId,
      title: task.title,
      subtitle: task.subtitle,
      cover: task.cover,
      description: task.description,
      category: task.category,
      task_type: task.taskType,
      difficulty: task.difficulty,
      age_min: task.ageMin,
      age_max: task.ageMax,
      estimated_duration: task.estimatedDuration,
      place: task.place
        ? {
            place_id: task.place.placeId,
            name: task.place.name,
          }
        : null,
      equipment_list: task.equipmentList,
      reservation_info: task.reservationInfo,
      status: task.status,
      questions: task.questions.map((question) => ({
        task_question_id: question.id,
        question: question.question,
        description: question.description,
        question_type: question.questionType,
        sort: question.sort,
        required: question.required,
      })),
      created_at: task.createdAt,
      updated_at: task.updatedAt,
    };
  }
}
