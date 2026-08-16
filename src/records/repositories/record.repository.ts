import { Injectable } from '@nestjs/common';
import { FamilyMemberStatus, FamilyStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { ListRecordsQueryDto } from '../dto/list-records-query.dto';

export const recordDetailInclude = {
  user: { select: { userId: true } },
  family: { select: { id: true, name: true } },
  explorer: { select: { id: true, name: true, type: true } },
  task: { select: { taskId: true, title: true } },
  place: { select: { placeId: true, name: true } },
  creator: { select: { userId: true } },
  answers: { orderBy: { createdAt: 'asc' } },
  notes: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { userId: true, nickname: true } } },
  },
  media: { where: { deletedAt: null }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] },
  ticket: { select: { ticketId: true, ticketNumber: true } },
} satisfies Prisma.RecordInclude;

export type RecordDetail = Prisma.RecordGetPayload<{ include: typeof recordDetailInclude }>;

@Injectable()
export class RecordRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByRecordId(recordId: string): Promise<RecordDetail | null> {
    return this.prisma.record.findFirst({
      where: { recordId, deletedAt: null },
      include: recordDetailInclude,
    });
  }

  listAccessibleForUser(userId: string, query: ListRecordsQueryDto): Promise<RecordDetail[]> {
    const dateEnd = query.date_to
      ? new Date(`${query.date_to.slice(0, 10)}T00:00:00.000Z`)
      : undefined;
    if (dateEnd) {
      dateEnd.setUTCDate(dateEnd.getUTCDate() + 1);
    }
    const completedDate =
      query.date_from || dateEnd
        ? {
            ...(query.date_from
              ? { gte: new Date(`${query.date_from.slice(0, 10)}T00:00:00.000Z`) }
              : {}),
            ...(dateEnd ? { lt: dateEnd } : {}),
          }
        : undefined;

    return this.prisma.record.findMany({
      where: {
        deletedAt: null,
        ...(query.explorer_id ? { explorerId: query.explorer_id } : {}),
        ...(query.family_id ? { familyId: query.family_id } : {}),
        ...(completedDate ? { completedDate } : {}),
        OR: [
          { userId },
          {
            family: {
              is: {
                status: FamilyStatus.ACTIVE,
                deletedAt: null,
                members: {
                  some: { userId, status: FamilyMemberStatus.ACTIVE, deletedAt: null },
                },
              },
            },
          },
        ],
      },
      include: recordDetailInclude,
      orderBy: [{ completedDate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  update(id: string, data: Prisma.RecordUpdateInput): Promise<RecordDetail> {
    return this.prisma.record.update({ where: { id }, data, include: recordDetailInclude });
  }
}
