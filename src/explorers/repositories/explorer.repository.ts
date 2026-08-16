import { Injectable } from '@nestjs/common';
import { ExplorerStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const explorerInclude = {
  family: {
    select: {
      id: true,
      name: true,
    },
  },
} satisfies Prisma.ExplorerProfileInclude;

export type ExplorerDetail = Prisma.ExplorerProfileGetPayload<{ include: typeof explorerInclude }>;

@Injectable()
export class ExplorerRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveById(id: string): Promise<ExplorerDetail | null> {
    return this.prisma.explorerProfile.findFirst({
      where: {
        id,
        status: ExplorerStatus.ACTIVE,
        deletedAt: null,
      },
      include: explorerInclude,
    });
  }

  findActiveByOwner(userId: string): Promise<ExplorerDetail[]> {
    return this.prisma.explorerProfile.findMany({
      where: {
        userId,
        status: ExplorerStatus.ACTIVE,
        deletedAt: null,
      },
      include: explorerInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  findActiveByFamily(familyId: string): Promise<ExplorerDetail[]> {
    return this.prisma.explorerProfile.findMany({
      where: {
        familyId,
        status: ExplorerStatus.ACTIVE,
        deletedAt: null,
      },
      include: explorerInclude,
      orderBy: { createdAt: 'asc' },
    });
  }

  create(data: Prisma.ExplorerProfileUncheckedCreateInput): Promise<ExplorerDetail> {
    return this.prisma.explorerProfile.create({ data, include: explorerInclude });
  }

  update(id: string, data: Prisma.ExplorerProfileUpdateInput): Promise<ExplorerDetail> {
    return this.prisma.explorerProfile.update({ where: { id }, data, include: explorerInclude });
  }
}
