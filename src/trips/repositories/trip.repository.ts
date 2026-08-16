import { Injectable } from '@nestjs/common';
import {
  FamilyMemberStatus,
  FamilyStatus,
  Prisma,
  TripTaskStatus,
  type TripTaskEventType,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { ListTripsQueryDto } from '../dto/list-trips-query.dto';

const tripDetailInclude = {
  user: {
    select: {
      userId: true,
      nickname: true,
    },
  },
  creator: {
    select: {
      userId: true,
    },
  },
  family: {
    select: {
      id: true,
      name: true,
    },
  },
  explorer: {
    select: {
      id: true,
      name: true,
      type: true,
    },
  },
  task: {
    select: {
      taskId: true,
      title: true,
    },
  },
  events: {
    orderBy: { createdAt: 'asc' },
    include: {
      operatorUser: {
        select: {
          userId: true,
        },
      },
    },
  },
} satisfies Prisma.TripTaskInclude;

export type TripDetail = Prisma.TripTaskGetPayload<{ include: typeof tripDetailInclude }>;

interface TripEventInput {
  operatorUserId: string;
  eventType: TripTaskEventType;
  oldValue?: Prisma.InputJsonValue;
  newValue?: Prisma.InputJsonValue;
}

@Injectable()
export class TripRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByTripTaskId(tripTaskId: string): Promise<TripDetail | null> {
    return this.prisma.tripTask.findFirst({
      where: { tripTaskId, deletedAt: null },
      include: tripDetailInclude,
    });
  }

  findByUserAndIdempotencyKey(userId: string, key: string): Promise<TripDetail | null> {
    return this.prisma.tripTask.findFirst({
      where: { userId, idempotencyKey: key, deletedAt: null },
      include: tripDetailInclude,
    });
  }

  listAccessibleForUser(userId: string, query: ListTripsQueryDto): Promise<TripDetail[]> {
    return this.prisma.tripTask.findMany({
      where: {
        deletedAt: null,
        ...(query.status ? { status: query.status } : {}),
        ...(query.family_id ? { familyId: query.family_id } : {}),
        OR: [
          { userId },
          {
            family: {
              is: {
                status: FamilyStatus.ACTIVE,
                deletedAt: null,
                members: {
                  some: {
                    userId,
                    status: FamilyMemberStatus.ACTIVE,
                    deletedAt: null,
                  },
                },
              },
            },
          },
        ],
      },
      include: tripDetailInclude,
      orderBy: [{ plannedDate: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createWithEvent(
    data: Prisma.TripTaskUncheckedCreateInput,
    event: TripEventInput,
  ): Promise<TripDetail> {
    return this.prisma.$transaction(async (transaction) => {
      const trip = await transaction.tripTask.create({ data });
      await transaction.tripTaskEvent.create({
        data: {
          tripTaskId: trip.id,
          operatorUserId: event.operatorUserId,
          eventType: event.eventType,
          ...(event.oldValue !== undefined ? { oldValue: event.oldValue } : {}),
          ...(event.newValue !== undefined ? { newValue: event.newValue } : {}),
        },
      });

      return transaction.tripTask.findUniqueOrThrow({
        where: { id: trip.id },
        include: tripDetailInclude,
      });
    });
  }

  async updateStateWithEvent(
    tripId: string,
    expectedStatuses: TripTaskStatus[],
    data: Prisma.TripTaskUpdateManyMutationInput,
    event: TripEventInput,
  ): Promise<TripDetail | null> {
    return this.prisma.$transaction(async (transaction) => {
      const result = await transaction.tripTask.updateMany({
        where: {
          id: tripId,
          status: { in: expectedStatuses },
          deletedAt: null,
        },
        data,
      });
      if (result.count !== 1) {
        return null;
      }

      await transaction.tripTaskEvent.create({
        data: {
          tripTaskId: tripId,
          operatorUserId: event.operatorUserId,
          eventType: event.eventType,
          ...(event.oldValue !== undefined ? { oldValue: event.oldValue } : {}),
          ...(event.newValue !== undefined ? { newValue: event.newValue } : {}),
        },
      });

      return transaction.tripTask.findUniqueOrThrow({
        where: { id: tripId },
        include: tripDetailInclude,
      });
    });
  }
}
