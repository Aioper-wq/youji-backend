import { Injectable } from '@nestjs/common';
import { BadgeStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const badgeDetailInclude = {
  rules: { orderBy: { createdAt: 'asc' }, include: { series: { select: { seriesId: true } } } },
} satisfies Prisma.BadgeInclude;

const userBadgeDetailInclude = {
  badge: { include: badgeDetailInclude },
  explorer: { select: { id: true, name: true, type: true } },
} satisfies Prisma.UserBadgeInclude;

export type BadgeDetail = Prisma.BadgeGetPayload<{ include: typeof badgeDetailInclude }>;
export type UserBadgeDetail = Prisma.UserBadgeGetPayload<{
  include: typeof userBadgeDetailInclude;
}>;

@Injectable()
export class BadgeRepository {
  constructor(private readonly prisma: PrismaService) {}

  listActive(): Promise<BadgeDetail[]> {
    return this.prisma.badge.findMany({
      where: { status: BadgeStatus.ACTIVE, deletedAt: null },
      include: badgeDetailInclude,
      orderBy: [{ rarity: 'asc' }, { createdAt: 'asc' }],
    });
  }

  listForUser(userId: string, explorerId?: string): Promise<UserBadgeDetail[]> {
    return this.prisma.userBadge.findMany({
      where: { userId, ...(explorerId ? { explorerId } : {}) },
      include: userBadgeDetailInclude,
      orderBy: [{ unlockedAt: 'desc' }, { createdAt: 'desc' }],
    });
  }
}
