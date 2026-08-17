import { Injectable } from '@nestjs/common';
import { FavoriteTargetType, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const favoriteSelect = {
  favoriteId: true,
  targetType: true,
  targetId: true,
  createdAt: true,
} satisfies Prisma.FavoriteSelect;

export type FavoriteDetail = Prisma.FavoriteGetPayload<{ select: typeof favoriteSelect }>;

@Injectable()
export class FavoriteRepository {
  constructor(private readonly prisma: PrismaService) {}

  upsert(
    userId: string,
    targetType: FavoriteTargetType,
    targetId: string,
    favoriteId: string,
    target: Pick<Prisma.FavoriteCreateInput, 'post' | 'task' | 'place' | 'series'>,
  ): Promise<FavoriteDetail> {
    return this.prisma.favorite.upsert({
      where: { userId_targetType_targetId: { userId, targetType, targetId } },
      create: {
        favoriteId,
        user: { connect: { id: userId } },
        targetType,
        targetId,
        ...target,
      },
      update: {},
      select: favoriteSelect,
    });
  }

  delete(userId: string, targetType: FavoriteTargetType, targetId: string) {
    return this.prisma.favorite.deleteMany({ where: { userId, targetType, targetId } });
  }

  list(userId: string): Promise<FavoriteDetail[]> {
    return this.prisma.favorite.findMany({
      where: { userId },
      select: favoriteSelect,
      orderBy: [{ createdAt: 'desc' }, { favoriteId: 'desc' }],
    });
  }
}
