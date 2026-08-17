import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FamilyRole, Prisma, TripTaskEventType, TripTaskStatus } from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { ChatService, type FamilySystemEvent } from '../chat/chat.service';
import { ExplorersService } from '../explorers/explorers.service';
import { FamiliesService } from '../families/families.service';
import { TasksService } from '../tasks/tasks.service';
import { CompletionService, type CompletionResponse } from '../completion/completion.service';
import type { CompleteTripDto } from '../completion/dto/complete-trip.dto';
import { CreateTripDto } from './dto/create-trip.dto';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import { PlanTripDto } from './dto/plan-trip.dto';
import { PostponeTripDto } from './dto/postpone-trip.dto';
import { TripRepository, type TripDetail } from './repositories/trip.repository';

export interface TripResponse {
  trip_task_id: string;
  user_id: string;
  created_by: string;
  family: { family_id: string; name: string } | null;
  explorer: { explorer_id: string; name: string; type: TripDetail['explorer']['type'] };
  task: { task_id: string; title: string };
  status: TripTaskStatus;
  planned_date: Date | null;
  start_time: Date | null;
  end_time: Date | null;
  completed_at: Date | null;
  cancelled_at: Date | null;
  events: Array<{
    event_type: TripTaskEventType;
    operator_user_id: string;
    old_value: unknown;
    new_value: unknown;
    created_at: Date;
  }>;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class TripsService {
  constructor(
    private readonly tripRepository: TripRepository,
    private readonly tasksService: TasksService,
    private readonly explorersService: ExplorersService,
    private readonly familiesService: FamiliesService,
    private readonly completionService: CompletionService,
    private readonly chatService: ChatService,
  ) {}

  async createTrip(
    userId: string,
    dto: CreateTripDto,
    idempotencyHeader?: string,
  ): Promise<TripResponse> {
    const idempotencyKey = this.normalizeIdempotencyKey(idempotencyHeader);
    if (idempotencyKey) {
      const existing = await this.tripRepository.findByUserAndIdempotencyKey(
        userId,
        idempotencyKey,
      );
      if (existing) {
        return this.toResponse(existing);
      }
    }

    const [task, explorer] = await Promise.all([
      this.tasksService.requirePublishedTask(dto.task_id),
      this.explorersService.getAccessibleExplorer(userId, dto.explorer_id),
    ]);

    if (dto.family_id) {
      await this.familiesService.assertRole(dto.family_id, userId, [
        FamilyRole.OWNER,
        FamilyRole.ADMIN,
        FamilyRole.MEMBER,
      ]);
      if (explorer.familyId !== dto.family_id) {
        throw new BadRequestException('家庭行程的探索者必须归属该家庭');
      }
    } else if (explorer.userId !== userId) {
      throw new ForbiddenException('非本人探索者需通过所属家庭创建行程');
    }

    try {
      const trip = await this.tripRepository.createWithEvent(
        {
          tripTaskId: await this.generateTripTaskId(),
          userId,
          familyId: dto.family_id || null,
          explorerId: explorer.id,
          taskId: task.id,
          createdBy: userId,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
        {
          operatorUserId: userId,
          eventType: TripTaskEventType.CREATE,
          newValue: {
            status: TripTaskStatus.PLANNING,
            task_id: task.taskId,
            explorer_id: explorer.id,
            family_id: dto.family_id || null,
          },
        },
      );
      const response = this.toResponse(trip);
      await this.notifyFamilyTripEvent(response, 'TRIP_CREATED');
      return response;
    } catch (error: unknown) {
      if (idempotencyKey && this.isIdempotencyConflict(error)) {
        const existing = await this.tripRepository.findByUserAndIdempotencyKey(
          userId,
          idempotencyKey,
        );
        if (existing) {
          return this.toResponse(existing);
        }
      }

      throw error;
    }
  }

  async listTrips(userId: string, query: ListTripsQueryDto): Promise<TripResponse[]> {
    const trips = await this.tripRepository.listAccessibleForUser(userId, query);
    return trips.map((trip) => this.toResponse(trip));
  }

  async getTrip(userId: string, tripTaskId: string): Promise<TripResponse> {
    const trip = await this.requireAccessibleTrip(userId, tripTaskId);
    return this.toResponse(trip);
  }

  async planTrip(userId: string, tripTaskId: string, dto: PlanTripDto): Promise<TripResponse> {
    const trip = await this.requireManageableTrip(userId, tripTaskId);
    this.assertTransition(trip.status, [TripTaskStatus.PLANNING], '当前行程不能设置日期');
    const plannedDate = this.toDateOnly(dto.planned_date);
    const updatedTrip = await this.requireUpdatedTrip(
      this.tripRepository.updateStateWithEvent(
        trip.id,
        [TripTaskStatus.PLANNING],
        { status: TripTaskStatus.PLANNED, plannedDate },
        {
          operatorUserId: userId,
          eventType: TripTaskEventType.CHANGE_DATE,
          oldValue: { status: TripTaskStatus.PLANNING, planned_date: null },
          newValue: { status: TripTaskStatus.PLANNED, planned_date: dto.planned_date },
        },
      ),
    );

    const response = this.toResponse(updatedTrip);
    await this.notifyFamilyTripEvent(response, 'TRIP_DATE_CHANGED');
    return response;
  }

  async postponeTrip(
    userId: string,
    tripTaskId: string,
    dto: PostponeTripDto,
  ): Promise<TripResponse> {
    const trip = await this.requireManageableTrip(userId, tripTaskId);
    this.assertTransition(trip.status, [TripTaskStatus.PLANNED], '当前行程不能延期');
    const plannedDate = this.toDateOnly(dto.planned_date);
    const updatedTrip = await this.requireUpdatedTrip(
      this.tripRepository.updateStateWithEvent(
        trip.id,
        [TripTaskStatus.PLANNED],
        { plannedDate },
        {
          operatorUserId: userId,
          eventType: TripTaskEventType.POSTPONE,
          oldValue: {
            status: TripTaskStatus.PLANNED,
            planned_date: this.formatDateOnly(trip.plannedDate),
          },
          newValue: { status: TripTaskStatus.PLANNED, planned_date: dto.planned_date },
        },
      ),
    );

    const response = this.toResponse(updatedTrip);
    await this.notifyFamilyTripEvent(response, 'TRIP_POSTPONED');
    return response;
  }

  async startTrip(userId: string, tripTaskId: string): Promise<TripResponse> {
    const trip = await this.requireManageableTrip(userId, tripTaskId);
    this.assertTransition(trip.status, [TripTaskStatus.PLANNED], '当前行程不能开始探索');
    const startTime = new Date();
    const updatedTrip = await this.requireUpdatedTrip(
      this.tripRepository.updateStateWithEvent(
        trip.id,
        [TripTaskStatus.PLANNED],
        { status: TripTaskStatus.IN_PROGRESS, startTime },
        {
          operatorUserId: userId,
          eventType: TripTaskEventType.START,
          oldValue: { status: TripTaskStatus.PLANNED },
          newValue: { status: TripTaskStatus.IN_PROGRESS, start_time: startTime.toISOString() },
        },
      ),
    );

    const response = this.toResponse(updatedTrip);
    await this.notifyFamilyTripEvent(response, 'TRIP_STARTED');
    return response;
  }

  async completeTrip(
    userId: string,
    tripTaskId: string,
    dto: CompleteTripDto,
  ): Promise<CompletionResponse> {
    const trip = await this.requireManageableTrip(userId, tripTaskId);
    const emitsCompletionEvent = trip.status === TripTaskStatus.IN_PROGRESS;
    const result = await this.completionService.completeTrip(userId, tripTaskId, dto);
    if (emitsCompletionEvent) {
      await this.chatService.notifyFamilyTripEventBestEffort(trip.familyId, 'TRIP_COMPLETED', {
        trip_task_id: trip.tripTaskId,
        task_title: trip.task.title,
        status: result.status,
        completed_at: result.ticket.completed_at.toISOString(),
      });
    }
    return result;
  }

  async cancelTrip(userId: string, tripTaskId: string): Promise<TripResponse> {
    const trip = await this.requireManageableTrip(userId, tripTaskId);
    const expectedStatuses = [TripTaskStatus.PLANNING, TripTaskStatus.PLANNED];
    this.assertTransition(trip.status, expectedStatuses, '当前行程不能取消');
    const cancelledAt = new Date();
    const updatedTrip = await this.requireUpdatedTrip(
      this.tripRepository.updateStateWithEvent(
        trip.id,
        expectedStatuses,
        { status: TripTaskStatus.CANCELLED, cancelledAt },
        {
          operatorUserId: userId,
          eventType: TripTaskEventType.CANCEL,
          oldValue: {
            status: trip.status,
            planned_date: this.formatDateOnly(trip.plannedDate),
          },
          newValue: { status: TripTaskStatus.CANCELLED, cancelled_at: cancelledAt.toISOString() },
        },
      ),
    );

    const response = this.toResponse(updatedTrip);
    await this.notifyFamilyTripEvent(response, 'TRIP_CANCELLED');
    return response;
  }

  private async requireAccessibleTrip(userId: string, tripTaskId: string): Promise<TripDetail> {
    const trip = await this.tripRepository.findActiveByTripTaskId(tripTaskId);
    if (!trip) {
      throw new NotFoundException('行程不存在或已删除');
    }

    await this.assertCanView(trip, userId);
    return trip;
  }

  private async requireManageableTrip(userId: string, tripTaskId: string): Promise<TripDetail> {
    const trip = await this.requireAccessibleTrip(userId, tripTaskId);
    await this.assertCanManage(trip, userId);
    return trip;
  }

  private async assertCanView(trip: TripDetail, userId: string): Promise<void> {
    if (trip.userId === userId) {
      return;
    }

    if (!trip.familyId) {
      throw new ForbiddenException('无权访问该行程');
    }

    await this.familiesService.assertActiveMembership(trip.familyId, userId);
  }

  private async assertCanManage(trip: TripDetail, userId: string): Promise<void> {
    if (!trip.familyId) {
      if (trip.userId !== userId) {
        throw new ForbiddenException('无权管理该行程');
      }
      return;
    }

    const membership = await this.familiesService.assertActiveMembership(trip.familyId, userId);
    if (membership.role === FamilyRole.OWNER || membership.role === FamilyRole.ADMIN) {
      return;
    }

    if (membership.role === FamilyRole.MEMBER && trip.userId === userId) {
      return;
    }

    throw new ForbiddenException('当前家庭角色无权管理该行程');
  }

  private assertTransition(
    currentStatus: TripTaskStatus,
    expectedStatuses: TripTaskStatus[],
    message: string,
  ): void {
    if (!expectedStatuses.includes(currentStatus)) {
      throw new ConflictException(message);
    }
  }

  private async requireUpdatedTrip(result: Promise<TripDetail | null>): Promise<TripDetail> {
    const trip = await result;
    if (!trip) {
      throw new ConflictException('行程状态已变化，请刷新后重试');
    }

    return trip;
  }

  private toDateOnly(value: string): Date {
    return new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  }

  private formatDateOnly(value: Date | null): string | null {
    return value ? value.toISOString().slice(0, 10) : null;
  }

  private normalizeIdempotencyKey(value?: string): string | undefined {
    const key = value?.trim();
    if (!key) {
      return undefined;
    }

    if (key.length > 128) {
      throw new BadRequestException('Idempotency-Key 不能超过 128 个字符');
    }

    return key;
  }

  private isIdempotencyConflict(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }

  private async generateTripTaskId(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const tripTaskId = generatePublicId('trip');
      if (!(await this.tripRepository.findActiveByTripTaskId(tripTaskId))) {
        return tripTaskId;
      }
    }

    throw new ConflictException('行程公开标识生成冲突，请重试');
  }

  private async notifyFamilyTripEvent(
    trip: TripResponse,
    event: Exclude<
      FamilySystemEvent,
      'FAMILY_MEMBER_JOINED' | 'FAMILY_MEMBER_LEFT' | 'TRIP_COMPLETED'
    >,
  ): Promise<void> {
    await this.chatService.notifyFamilyTripEventBestEffort(trip.family?.family_id ?? null, event, {
      trip_task_id: trip.trip_task_id,
      task_title: trip.task.title,
      status: trip.status,
      planned_date: this.formatDateOnly(trip.planned_date),
      start_time: trip.start_time?.toISOString() ?? null,
      cancelled_at: trip.cancelled_at?.toISOString() ?? null,
    });
  }

  private toResponse(trip: TripDetail): TripResponse {
    return {
      trip_task_id: trip.tripTaskId,
      user_id: trip.user.userId,
      created_by: trip.creator.userId,
      family: trip.family
        ? {
            family_id: trip.family.id,
            name: trip.family.name,
          }
        : null,
      explorer: {
        explorer_id: trip.explorer.id,
        name: trip.explorer.name,
        type: trip.explorer.type,
      },
      task: {
        task_id: trip.task.taskId,
        title: trip.task.title,
      },
      status: trip.status,
      planned_date: trip.plannedDate,
      start_time: trip.startTime,
      end_time: trip.endTime,
      completed_at: trip.completedAt,
      cancelled_at: trip.cancelledAt,
      events: trip.events.map((event) => ({
        event_type: event.eventType,
        operator_user_id: event.operatorUser.userId,
        old_value: event.oldValue,
        new_value: event.newValue,
        created_at: event.createdAt,
      })),
      created_at: trip.createdAt,
      updated_at: trip.updatedAt,
    };
  }
}
