import { Injectable } from '@nestjs/common';
import { FamilyMemberStatus, FamilyStatus, Prisma, type FamilyMember } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const familyDetailInclude = {
  owner: {
    select: {
      userId: true,
      nickname: true,
      avatar: true,
    },
  },
  members: {
    where: {
      status: FamilyMemberStatus.ACTIVE,
      deletedAt: null,
    },
    orderBy: {
      joinedAt: 'asc',
    },
    include: {
      user: {
        select: {
          userId: true,
          nickname: true,
          avatar: true,
        },
      },
    },
  },
} satisfies Prisma.FamilyInclude;

export type FamilyDetail = Prisma.FamilyGetPayload<{ include: typeof familyDetailInclude }>;

@Injectable()
export class FamilyRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createWithOwner(data: {
    name: string;
    avatar?: string;
    ownerUserId: string;
  }): Promise<FamilyDetail> {
    return this.prisma.$transaction(async (transaction) => {
      const family = await transaction.family.create({
        data: {
          name: data.name,
          avatar: data.avatar || null,
          ownerUserId: data.ownerUserId,
        },
      });

      await transaction.familyMember.create({
        data: {
          familyId: family.id,
          userId: data.ownerUserId,
          role: 'OWNER',
        },
      });

      await transaction.user.update({
        where: { id: data.ownerUserId },
        data: { currentFamilyId: family.id },
      });

      return transaction.family.findUniqueOrThrow({
        where: { id: family.id },
        include: familyDetailInclude,
      });
    });
  }

  async findCurrentByUserId(userId: string): Promise<FamilyDetail | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { currentFamilyId: true },
    });

    if (!user?.currentFamilyId) {
      return null;
    }

    return this.findActiveByIdForUser(user.currentFamilyId, userId);
  }

  findActiveByIdForUser(familyId: string, userId: string): Promise<FamilyDetail | null> {
    return this.prisma.family.findFirst({
      where: {
        id: familyId,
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
      include: familyDetailInclude,
    });
  }

  findActiveMembership(familyId: string, userId: string): Promise<FamilyMember | null> {
    return this.prisma.familyMember.findFirst({
      where: {
        familyId,
        userId,
        status: FamilyMemberStatus.ACTIVE,
        deletedAt: null,
        family: {
          status: FamilyStatus.ACTIVE,
          deletedAt: null,
        },
      },
    });
  }

  async updateFamily(familyId: string, data: Prisma.FamilyUpdateInput): Promise<FamilyDetail> {
    await this.prisma.family.update({ where: { id: familyId }, data });
    return this.prisma.family.findUniqueOrThrow({
      where: { id: familyId },
      include: familyDetailInclude,
    });
  }

  async addMember(data: {
    familyId: string;
    userId: string;
    role: 'ADMIN' | 'MEMBER' | 'CHILD';
  }): Promise<FamilyDetail> {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.familyMember.create({
        data: {
          familyId: data.familyId,
          userId: data.userId,
          role: data.role,
        },
      });

      const targetUser = await transaction.user.findUniqueOrThrow({
        where: { id: data.userId },
        select: { currentFamilyId: true },
      });

      if (!targetUser.currentFamilyId) {
        await transaction.user.update({
          where: { id: data.userId },
          data: { currentFamilyId: data.familyId },
        });
      }

      return transaction.family.findUniqueOrThrow({
        where: { id: data.familyId },
        include: familyDetailInclude,
      });
    });
  }

  async removeMember(familyId: string, userId: string): Promise<FamilyDetail> {
    return this.prisma.$transaction(async (transaction) => {
      await transaction.familyMember.updateMany({
        where: {
          familyId,
          userId,
          status: FamilyMemberStatus.ACTIVE,
          deletedAt: null,
        },
        data: {
          status: FamilyMemberStatus.REMOVED,
          deletedAt: new Date(),
        },
      });
      await transaction.user.updateMany({
        where: { id: userId, currentFamilyId: familyId },
        data: { currentFamilyId: null },
      });
      return transaction.family.findUniqueOrThrow({
        where: { id: familyId },
        include: familyDetailInclude,
      });
    });
  }
}
