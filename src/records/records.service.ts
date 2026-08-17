import {
  BadRequestException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FamilyRole, type RecordMediaType, type TaskQuestionType } from '@prisma/client';

import { FamiliesService } from '../families/families.service';
import { ListRecordsQueryDto } from './dto/list-records-query.dto';
import { UpdateRecordDto } from './dto/update-record.dto';
import { RecordRepository, type RecordDetail } from './repositories/record.repository';

export interface RecordResponse {
  record_id: string;
  user_id: string;
  created_by: string;
  family: { family_id: string; name: string } | null;
  explorer: { explorer_id: string; name: string; type: RecordDetail['explorer']['type'] };
  task: { task_id: string; title: string };
  place: { place_id: string; name: string };
  title: string;
  summary: string | null;
  completed_date: Date;
  answers: Array<{
    task_question_id: string;
    question_snapshot: string;
    question_type_snapshot: TaskQuestionType;
    answer_text: string | null;
    answer_json: unknown;
  }>;
  notes: Array<{
    author_user_id: string;
    author_nickname: string;
    content: string;
    created_at: Date;
    updated_at: Date;
  }>;
  media: Array<{
    media_id: string;
    media_type: RecordMediaType;
    width: number | null;
    height: number | null;
    size: number | null;
    mime_type: string | null;
    sort: number;
    created_at: Date;
  }>;
  ticket: { ticket_id: string; ticket_number: string } | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class RecordsService {
  constructor(
    private readonly recordRepository: RecordRepository,
    @Inject(forwardRef(() => FamiliesService))
    private readonly familiesService: FamiliesService,
  ) {}

  async listRecords(userId: string, query: ListRecordsQueryDto): Promise<RecordResponse[]> {
    if (query.date_from && query.date_to && query.date_from > query.date_to) {
      throw new BadRequestException('开始日期不能晚于结束日期');
    }

    const records = await this.recordRepository.listAccessibleForUser(userId, query);
    return records.map((record) => this.toResponse(record));
  }

  async getRecord(userId: string, recordId: string): Promise<RecordResponse> {
    const record = await this.requireAccessibleRecord(userId, recordId);
    return this.toResponse(record);
  }

  async updateRecord(
    userId: string,
    recordId: string,
    dto: UpdateRecordDto,
  ): Promise<RecordResponse> {
    const record = await this.requireAccessibleRecord(userId, recordId);
    await this.assertCanManage(record, userId);

    const data = {
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.summary !== undefined ? { summary: dto.summary || null } : {}),
    };
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }

    return this.toResponse(await this.recordRepository.update(record.id, data));
  }

  async requireAccessibleRecord(userId: string, recordId: string): Promise<RecordDetail> {
    const record = await this.recordRepository.findActiveByRecordId(recordId);
    if (!record) {
      throw new NotFoundException('探索记录不存在或已删除');
    }
    await this.assertCanView(record, userId);
    return record;
  }

  async requireManageableRecord(userId: string, recordId: string): Promise<RecordDetail> {
    const record = await this.requireAccessibleRecord(userId, recordId);
    await this.assertCanManage(record, userId);
    return record;
  }

  private async assertCanView(record: RecordDetail, userId: string): Promise<void> {
    if (record.userId === userId) {
      return;
    }
    if (record.familyId) {
      await this.familiesService.assertActiveMembership(record.familyId, userId);
      return;
    }
    throw new ForbiddenException('无权访问该探索记录');
  }

  private async assertCanManage(record: RecordDetail, userId: string): Promise<void> {
    if (!record.familyId) {
      if (record.userId !== userId) {
        throw new ForbiddenException('无权修改该探索记录');
      }
      return;
    }

    const membership = await this.familiesService.assertActiveMembership(record.familyId, userId);
    if (membership.role === FamilyRole.OWNER || membership.role === FamilyRole.ADMIN) {
      return;
    }
    if (membership.role === FamilyRole.MEMBER && record.userId === userId) {
      return;
    }
    throw new ForbiddenException('当前家庭角色无权修改该探索记录');
  }

  private toResponse(record: RecordDetail): RecordResponse {
    return {
      record_id: record.recordId,
      user_id: record.user.userId,
      created_by: record.creator.userId,
      family: record.family ? { family_id: record.family.id, name: record.family.name } : null,
      explorer: {
        explorer_id: record.explorer.id,
        name: record.explorer.name,
        type: record.explorer.type,
      },
      task: { task_id: record.task.taskId, title: record.task.title },
      place: { place_id: record.place.placeId, name: record.place.name },
      title: record.title,
      summary: record.summary,
      completed_date: record.completedDate,
      answers: record.answers.map((answer) => ({
        task_question_id: answer.taskQuestionId,
        question_snapshot: answer.questionSnapshot,
        question_type_snapshot: answer.questionTypeSnapshot,
        answer_text: answer.answerText,
        answer_json: answer.answerJson,
      })),
      notes: record.notes.map((note) => ({
        author_user_id: note.author.userId,
        author_nickname: note.author.nickname,
        content: note.content,
        created_at: note.createdAt,
        updated_at: note.updatedAt,
      })),
      media: record.media.map((media) => ({
        media_id: media.mediaId,
        media_type: media.mediaType,
        width: media.width,
        height: media.height,
        size: media.size,
        mime_type: media.mimeType,
        sort: media.sort,
        created_at: media.createdAt,
      })),
      ticket: record.ticket
        ? { ticket_id: record.ticket.ticketId, ticket_number: record.ticket.ticketNumber }
        : null,
      created_at: record.createdAt,
      updated_at: record.updatedAt,
    };
  }
}
