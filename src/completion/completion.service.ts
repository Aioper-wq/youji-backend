import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ExplorerStatus,
  FamilyRole,
  PlaceCategory,
  PlaceStatus,
  Prisma,
  TaskStatus,
  TicketStyle,
  TripTaskEventType,
  TripTaskStatus,
} from '@prisma/client';

import {
  AchievementsService,
  type BadgeResponse,
  type SeriesProgressResponse,
} from '../achievements/achievements.service';
import { generatePublicId } from '../common/utils/public-id.util';
import { FamiliesService } from '../families/families.service';
import { PrismaService } from '../prisma/prisma.service';
import { CompleteTripAnswerDto, CompleteTripDto } from './dto/complete-trip.dto';

const completionTripInclude = {
  family: { select: { id: true, name: true } },
  explorer: { select: { id: true, name: true, type: true, status: true, deletedAt: true } },
  task: {
    include: {
      place: {
        select: {
          id: true,
          placeId: true,
          name: true,
          category: true,
          status: true,
          deletedAt: true,
        },
      },
      questions: { orderBy: { sort: 'asc' } },
    },
  },
  record: {
    include: {
      answers: true,
      notes: { where: { deletedAt: null } },
      media: { where: { deletedAt: null } },
      ticket: true,
    },
  },
} satisfies Prisma.TripTaskInclude;

type CompletionTrip = Prisma.TripTaskGetPayload<{ include: typeof completionTripInclude }>;
type TransactionClient = Prisma.TransactionClient;

class TripStateChangedError extends Error {}

export interface CompletionResponse {
  trip_task_id: string;
  status: TripTaskStatus;
  record: {
    record_id: string;
    title: string;
    summary: string | null;
    completed_date: Date;
    answer_count: number;
    note_count: number;
    media_count: number;
  };
  ticket: {
    ticket_id: string;
    ticket_number: string;
    title: string;
    ticket_style: TicketStyle;
    category: string;
    completed_at: Date;
  };
  new_badges: BadgeResponse[];
  series_progress: SeriesProgressResponse[];
  ticket_folder: {
    folder_id: string;
    level: number;
    ticket_count: number;
    unlocked_at: Date;
  };
  idempotent: boolean;
}

@Injectable()
export class CompletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly familiesService: FamiliesService,
    private readonly achievementsService: AchievementsService,
  ) {}

  async completeTrip(
    userId: string,
    tripTaskId: string,
    dto: CompleteTripDto,
  ): Promise<CompletionResponse> {
    const trip = await this.requireManageableTrip(userId, tripTaskId);
    if (trip.status === TripTaskStatus.COMPLETED) {
      return this.toExistingCompletion(trip);
    }
    if (trip.status !== TripTaskStatus.IN_PROGRESS) {
      throw new ConflictException('当前行程不在探索中，不能完成');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const completedAt = new Date();
        const locked = await tx.tripTask.updateMany({
          where: { id: trip.id, status: TripTaskStatus.IN_PROGRESS, deletedAt: null },
          data: { status: TripTaskStatus.COMPLETED, completedAt, endTime: completedAt },
        });
        if (locked.count !== 1) {
          throw new TripStateChangedError();
        }

        const lockedTrip = await tx.tripTask.findUniqueOrThrow({
          where: { id: trip.id },
          include: completionTripInclude,
        });
        this.assertCompletionPrerequisites(lockedTrip);
        const answers = this.validateAndNormalizeAnswers(lockedTrip, dto);
        this.assertMediaObjectKeys(dto);
        const place = lockedTrip.task.place;
        if (!place) {
          throw new ConflictException('当前任务未关联有效探索地点，不能完成');
        }

        const record = await tx.record.create({
          data: {
            recordId: generatePublicId('record'),
            userId: lockedTrip.userId,
            familyId: lockedTrip.familyId,
            explorerId: lockedTrip.explorerId,
            tripTaskId: lockedTrip.id,
            taskId: lockedTrip.taskId,
            placeId: place.id,
            title: dto.title?.trim() || lockedTrip.task.title,
            summary: dto.summary?.trim() || null,
            completedDate: this.toDateOnly(completedAt),
            createdBy: userId,
            ...(answers.length > 0
              ? {
                  answers: {
                    create: answers.map((answer) => ({
                      taskQuestionId: answer.taskQuestionId,
                      questionSnapshot: answer.questionSnapshot,
                      questionTypeSnapshot: answer.questionTypeSnapshot,
                      ...(answer.answerText ? { answerText: answer.answerText } : {}),
                      ...(answer.answerJson !== undefined ? { answerJson: answer.answerJson } : {}),
                    })),
                  },
                }
              : {}),
            ...(dto.notes?.length
              ? {
                  notes: {
                    create: dto.notes.map((note) => ({
                      authorUserId: userId,
                      content: note.content.trim(),
                    })),
                  },
                }
              : {}),
            ...(dto.media?.length
              ? {
                  media: {
                    create: dto.media.map((media) => ({
                      mediaId: generatePublicId('media'),
                      uploaderUserId: userId,
                      mediaType: media.media_type,
                      objectKey: media.object_key.trim(),
                      thumbnailKey: media.thumbnail_key?.trim() || null,
                      width: media.width,
                      height: media.height,
                      size: media.size,
                      mimeType: media.mime_type?.trim() || null,
                      sort: media.sort,
                    })),
                  },
                }
              : {}),
          },
          include: { answers: true, notes: true, media: true },
        });

        const context = {
          userId: lockedTrip.userId,
          explorerId: lockedTrip.explorerId,
          taskId: lockedTrip.taskId,
          placeId: place.id,
          category: lockedTrip.task.category,
        };
        const seriesId = await this.achievementsService.resolveTicketSeriesId(tx, context);
        const ticket = await tx.ticketStub.create({
          data: {
            ticketId: generatePublicId('ticket'),
            ticketNumber: this.generateTicketNumber(completedAt),
            userId: lockedTrip.userId,
            familyId: lockedTrip.familyId,
            explorerId: lockedTrip.explorerId,
            recordId: record.id,
            tripTaskId: lockedTrip.id,
            taskId: lockedTrip.taskId,
            placeId: place.id,
            seriesId,
            title: record.title,
            subtitle: lockedTrip.task.subtitle,
            ticketStyle: this.resolveTicketStyle(place.category, lockedTrip.task.category),
            category: lockedTrip.task.category,
            completedAt,
          },
        });
        const folder = await this.refreshTicketFolder(tx, lockedTrip.userId);
        const achievements = await this.achievementsService.recalculateForCompletion(tx, context);
        await tx.tripTaskEvent.create({
          data: {
            tripTaskId: lockedTrip.id,
            operatorUserId: userId,
            eventType: TripTaskEventType.COMPLETE,
            oldValue: { status: TripTaskStatus.IN_PROGRESS },
            newValue: {
              status: TripTaskStatus.COMPLETED,
              completed_at: completedAt.toISOString(),
              record_id: record.recordId,
              ticket_id: ticket.ticketId,
            },
          },
        });

        return {
          trip_task_id: lockedTrip.tripTaskId,
          status: TripTaskStatus.COMPLETED,
          record: {
            record_id: record.recordId,
            title: record.title,
            summary: record.summary,
            completed_date: record.completedDate,
            answer_count: record.answers.length,
            note_count: record.notes.length,
            media_count: record.media.length,
          },
          ticket: {
            ticket_id: ticket.ticketId,
            ticket_number: ticket.ticketNumber,
            title: ticket.title,
            ticket_style: ticket.ticketStyle,
            category: ticket.category,
            completed_at: ticket.completedAt,
          },
          new_badges: achievements.newBadges,
          series_progress: achievements.seriesProgress,
          ticket_folder: {
            folder_id: folder.folderId,
            level: folder.level,
            ticket_count: folder.ticketCount,
            unlocked_at: folder.unlockedAt,
          },
          idempotent: false,
        };
      });
    } catch (error: unknown) {
      if (error instanceof TripStateChangedError) {
        const latest = await this.requireManageableTrip(userId, tripTaskId);
        if (latest.status === TripTaskStatus.COMPLETED) {
          return this.toExistingCompletion(latest);
        }
        throw new ConflictException('行程状态已变化，请刷新后重试');
      }
      throw error;
    }
  }

  private async requireManageableTrip(userId: string, tripTaskId: string): Promise<CompletionTrip> {
    const trip = await this.prisma.tripTask.findFirst({
      where: { tripTaskId, deletedAt: null },
      include: completionTripInclude,
    });
    if (!trip) {
      throw new NotFoundException('行程不存在或已删除');
    }
    if (!trip.familyId) {
      if (trip.userId !== userId) {
        throw new ForbiddenException('无权完成该行程');
      }
      return trip;
    }

    const membership = await this.familiesService.assertActiveMembership(trip.familyId, userId);
    if (membership.role === FamilyRole.OWNER || membership.role === FamilyRole.ADMIN) {
      return trip;
    }
    if (membership.role === FamilyRole.MEMBER && trip.userId === userId) {
      return trip;
    }
    throw new ForbiddenException('当前家庭角色无权完成该行程');
  }

  private assertCompletionPrerequisites(trip: CompletionTrip): void {
    if (trip.explorer.status !== ExplorerStatus.ACTIVE || trip.explorer.deletedAt) {
      throw new ConflictException('探索者档案不可用，不能完成行程');
    }
    if (trip.task.status !== TaskStatus.PUBLISHED || trip.task.deletedAt) {
      throw new ConflictException('探索任务不可用，不能完成行程');
    }
    if (
      !trip.task.place ||
      trip.task.place.status !== PlaceStatus.PUBLISHED ||
      trip.task.place.deletedAt
    ) {
      throw new ConflictException('探索地点不可用，不能完成行程');
    }
  }

  private validateAndNormalizeAnswers(
    trip: CompletionTrip,
    dto: CompleteTripDto,
  ): Array<{
    taskQuestionId: string;
    questionSnapshot: string;
    questionTypeSnapshot: CompletionTrip['task']['questions'][number]['questionType'];
    answerText?: string;
    answerJson?: Prisma.InputJsonValue;
  }> {
    const answersByQuestionId = new Map<string, CompleteTripAnswerDto>();
    for (const answer of dto.answers ?? []) {
      if (answersByQuestionId.has(answer.task_question_id)) {
        throw new ConflictException('同一题目不能重复提交答案');
      }
      answersByQuestionId.set(answer.task_question_id, answer);
    }

    const questionsById = new Map(trip.task.questions.map((question) => [question.id, question]));
    for (const answer of answersByQuestionId.values()) {
      if (!questionsById.has(answer.task_question_id)) {
        throw new ConflictException('提交了不属于当前任务的问题答案');
      }
    }

    const normalized = trip.task.questions.flatMap((question) => {
      const answer = answersByQuestionId.get(question.id);
      const answerText = answer?.answer_text?.trim();
      const hasAnswer = Boolean(answerText) || answer?.answer_json !== undefined;
      if (question.required && !hasAnswer) {
        throw new ConflictException(`必答题未完成：${question.question}`);
      }
      if (!answer) {
        return [];
      }
      if (!hasAnswer) {
        throw new ConflictException(`答案不能为空：${question.question}`);
      }
      return [
        {
          taskQuestionId: question.id,
          questionSnapshot: question.question,
          questionTypeSnapshot: question.questionType,
          ...(answerText ? { answerText } : {}),
          ...(answer.answer_json !== undefined
            ? { answerJson: answer.answer_json as Prisma.InputJsonValue }
            : {}),
        },
      ];
    });
    return normalized;
  }

  private assertMediaObjectKeys(dto: CompleteTripDto): void {
    const sorts = new Set<number>();
    for (const media of dto.media ?? []) {
      if (sorts.has(media.sort)) {
        throw new ConflictException('媒体排序值不能重复');
      }
      sorts.add(media.sort);
      this.assertObjectKey(media.object_key, 'object_key');
      if (media.thumbnail_key) {
        this.assertObjectKey(media.thumbnail_key, 'thumbnail_key');
      }
    }
  }

  private assertObjectKey(value: string, field: string): void {
    const key = value.trim();
    if (
      !key ||
      key.startsWith('/') ||
      key.startsWith('~') ||
      key.includes('\\') ||
      key.includes('..') ||
      /^[a-z][a-z0-9+.-]*:/i.test(key)
    ) {
      throw new ConflictException(`${field} 必须是安全的 COS object_key，不能使用本机路径或 URL`);
    }
  }

  private async refreshTicketFolder(tx: TransactionClient, userId: string) {
    const ticketCount = await tx.ticketStub.count({ where: { userId, deletedAt: null } });
    const existing = await tx.ticketFolder.findUnique({ where: { userId } });
    const targetLevel = this.resolveFolderLevel(ticketCount);
    return tx.ticketFolder.upsert({
      where: { userId },
      create: {
        folderId: generatePublicId('folder'),
        userId,
        level: targetLevel,
        ticketCount,
      },
      update: {
        level: Math.max(existing?.level ?? 1, targetLevel),
        ticketCount,
      },
    });
  }

  private resolveFolderLevel(ticketCount: number): number {
    if (ticketCount >= 300) return 5;
    if (ticketCount >= 100) return 4;
    if (ticketCount >= 30) return 3;
    if (ticketCount >= 10) return 2;
    return 1;
  }

  private resolveTicketStyle(placeCategory: PlaceCategory, taskCategory: string): TicketStyle {
    const taskStyle = taskCategory.trim().toUpperCase();
    if (taskStyle === 'TRAVEL') return TicketStyle.TRAVEL;
    if (taskStyle === 'READING' || placeCategory === PlaceCategory.LIBRARY)
      return TicketStyle.READING;
    if (taskStyle === 'EVENT') return TicketStyle.EVENT;
    switch (placeCategory) {
      case PlaceCategory.MUSEUM:
        return TicketStyle.MUSEUM;
      case PlaceCategory.SCIENCE_MUSEUM:
        return TicketStyle.SCIENCE;
      case PlaceCategory.CULTURAL_CENTER:
      case PlaceCategory.HISTORICAL_CULTURAL:
        return TicketStyle.CULTURE;
      case PlaceCategory.NATURAL:
      case PlaceCategory.SCENIC_AREA:
        return TicketStyle.NATURE;
      case PlaceCategory.MOUNTAIN:
        return TicketStyle.MOUNTAIN;
      case PlaceCategory.CITY:
        return TicketStyle.CITY;
      default:
        return TicketStyle.DEFAULT;
    }
  }

  private generateTicketNumber(completedAt: Date): string {
    const datePart = completedAt.toISOString().slice(0, 10).replaceAll('-', '');
    return `EXP-${datePart}-${generatePublicId('x').slice(2)}`;
  }

  private toDateOnly(value: Date): Date {
    return new Date(`${value.toISOString().slice(0, 10)}T00:00:00.000Z`);
  }

  private async toExistingCompletion(trip: CompletionTrip): Promise<CompletionResponse> {
    const record = trip.record;
    if (!record?.ticket || trip.status !== TripTaskStatus.COMPLETED) {
      throw new ConflictException('已完成行程的核心记录不完整，请联系管理员');
    }
    const ticket = record.ticket;
    if (!ticket) {
      throw new ConflictException('已完成行程的数字票根不完整，请联系管理员');
    }
    const [folder, progress] = await Promise.all([
      this.prisma.ticketFolder.findUnique({ where: { userId: trip.userId } }),
      this.prisma.seriesProgress.findMany({
        where: { explorerId: trip.explorerId },
        include: { series: { select: { seriesId: true, ruleType: true } } },
        orderBy: { updatedAt: 'desc' },
      }),
    ]);
    if (!folder) {
      throw new ConflictException('已完成行程的票根夹不完整，请联系管理员');
    }
    return {
      trip_task_id: trip.tripTaskId,
      status: TripTaskStatus.COMPLETED,
      record: {
        record_id: record.recordId,
        title: record.title,
        summary: record.summary,
        completed_date: record.completedDate,
        answer_count: record.answers.length,
        note_count: record.notes.length,
        media_count: record.media.length,
      },
      ticket: {
        ticket_id: ticket.ticketId,
        ticket_number: ticket.ticketNumber,
        title: ticket.title,
        ticket_style: ticket.ticketStyle,
        category: ticket.category,
        completed_at: ticket.completedAt,
      },
      new_badges: [],
      series_progress: progress.map((item) => ({
        series_id: item.series.seriesId,
        explorer_id: item.explorerId,
        rule_type: item.series.ruleType,
        supported: true,
        completed_count: item.completedCount,
        target_count: item.targetCount,
        progress_percent: item.progressPercent,
        completed_at: item.completedAt,
        created_at: item.createdAt,
        updated_at: item.updatedAt,
      })),
      ticket_folder: {
        folder_id: folder.folderId,
        level: folder.level,
        ticket_count: folder.ticketCount,
        unlocked_at: folder.unlockedAt,
      },
      idempotent: true,
    };
  }
}
