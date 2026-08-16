import { Injectable } from '@nestjs/common';
import { Prisma, type User, type UserStatus } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { id, deletedAt: null } });
  }

  findByUserId(userId: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { userId } });
  }

  findActiveByUserId(userId: string): Promise<User | null> {
    return this.prisma.user.findFirst({ where: { userId, deletedAt: null } });
  }

  findByAccount(account: string): Promise<User | null> {
    return this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        OR: [{ phone: account }, { email: account.toLowerCase() }],
      },
    });
  }

  findByPhoneOrEmail(phone?: string, email?: string): Promise<User | null> {
    const conditions: Prisma.UserWhereInput[] = [];

    if (phone) {
      conditions.push({ phone });
    }

    if (email) {
      conditions.push({ email });
    }

    if (conditions.length === 0) {
      return Promise.resolve(null);
    }

    return this.prisma.user.findFirst({ where: { OR: conditions } });
  }

  create(data: Prisma.UserCreateInput): Promise<User> {
    return this.prisma.user.create({ data });
  }

  updateProfile(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    return this.prisma.user.update({ where: { id }, data });
  }

  updateLastLogin(id: string): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: { lastLoginAt: new Date() },
    });
  }

  updateCurrentFamily(id: string, familyId: string): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: { currentFamilyId: familyId },
    });
  }

  updateStatus(id: string, status: UserStatus): Promise<User> {
    return this.prisma.user.update({ where: { id }, data: { status } });
  }
}
