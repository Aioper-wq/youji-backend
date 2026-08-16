import { Injectable } from '@nestjs/common';
import { PlaceStatus, Prisma, TaskStatus } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { ListTasksQueryDto } from '../dto/list-tasks-query.dto';

const taskDetailInclude = {
  place: {
    select: {
      id: true,
      placeId: true,
      name: true,
      status: true,
    },
  },
  questions: {
    orderBy: { sort: 'asc' },
  },
} satisfies Prisma.TaskInclude;

export type TaskDetail = Prisma.TaskGetPayload<{ include: typeof taskDetailInclude }>;

@Injectable()
export class TaskRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByTaskId(taskId: string): Promise<TaskDetail | null> {
    return this.prisma.task.findFirst({
      where: { taskId, deletedAt: null },
      include: taskDetailInclude,
    });
  }

  findPublishedByTaskId(taskId: string): Promise<TaskDetail | null> {
    return this.prisma.task.findFirst({
      where: {
        taskId,
        status: TaskStatus.PUBLISHED,
        deletedAt: null,
        OR: [
          { placeId: null },
          { place: { is: { status: PlaceStatus.PUBLISHED, deletedAt: null } } },
        ],
      },
      include: taskDetailInclude,
    });
  }

  listPublished(query: ListTasksQueryDto): Promise<TaskDetail[]> {
    return this.prisma.task.findMany({
      where: {
        status: TaskStatus.PUBLISHED,
        deletedAt: null,
        OR: [
          { placeId: null },
          { place: { is: { status: PlaceStatus.PUBLISHED, deletedAt: null } } },
        ],
        ...(query.category ? { category: query.category.trim().toUpperCase() } : {}),
        ...(query.task_type ? { taskType: query.task_type } : {}),
      },
      include: taskDetailInclude,
      orderBy: [{ createdAt: 'desc' }, { title: 'asc' }],
    });
  }

  create(data: Prisma.TaskCreateInput): Promise<TaskDetail> {
    return this.prisma.task.create({ data, include: taskDetailInclude });
  }

  update(id: string, data: Prisma.TaskUpdateInput): Promise<TaskDetail> {
    return this.prisma.task.update({ where: { id }, data, include: taskDetailInclude });
  }
}
