import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const profileSelect = {
  id: true,
  userId: true,
  avatar: true,
  nickname: true,
  signature: true,
} satisfies Prisma.UserSelect;

export type PublicProfile = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

@Injectable()
export class ProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByUserId(userId: string): Promise<PublicProfile | null> {
    return this.prisma.user.findFirst({
      where: { userId, status: 'ACTIVE', deletedAt: null },
      select: profileSelect,
    });
  }

  countBadges(userId: string): Promise<number> {
    return this.prisma.userBadge.count({ where: { userId } });
  }
}
