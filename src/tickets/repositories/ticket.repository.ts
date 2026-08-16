import { Injectable } from '@nestjs/common';
import { FamilyMemberStatus, FamilyStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { ListTicketsQueryDto } from '../dto/list-tickets-query.dto';

export const ticketDetailInclude = {
  user: { select: { userId: true } },
  family: { select: { id: true, name: true } },
  explorer: { select: { id: true, name: true, type: true } },
  record: { select: { recordId: true, title: true } },
  task: { select: { taskId: true, title: true } },
  place: { select: { placeId: true, name: true } },
  series: { select: { seriesId: true, name: true } },
} satisfies Prisma.TicketStubInclude;

export type TicketDetail = Prisma.TicketStubGetPayload<{ include: typeof ticketDetailInclude }>;

@Injectable()
export class TicketRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByTicketId(ticketId: string): Promise<TicketDetail | null> {
    return this.prisma.ticketStub.findFirst({
      where: { ticketId, deletedAt: null },
      include: ticketDetailInclude,
    });
  }

  listAccessibleForUser(userId: string, query: ListTicketsQueryDto): Promise<TicketDetail[]> {
    const dateStart = query.date ? new Date(`${query.date.slice(0, 10)}T00:00:00.000Z`) : undefined;
    const completedAt = dateStart
      ? { gte: dateStart, lt: new Date(dateStart.getTime() + 24 * 60 * 60 * 1000) }
      : undefined;

    return this.prisma.ticketStub.findMany({
      where: {
        deletedAt: null,
        ...(query.explorer_id ? { explorerId: query.explorer_id } : {}),
        ...(query.category ? { category: query.category } : {}),
        ...(query.series_id ? { series: { is: { seriesId: query.series_id } } } : {}),
        ...(completedAt ? { completedAt } : {}),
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
      include: ticketDetailInclude,
      orderBy: [{ completedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }

  findFolderByUserId(userId: string) {
    return this.prisma.ticketFolder.findUnique({ where: { userId } });
  }
}
