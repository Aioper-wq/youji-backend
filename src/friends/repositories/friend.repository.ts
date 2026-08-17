import { Injectable } from '@nestjs/common';
import { FriendRequestStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const publicUserSelect = {
  id: true,
  userId: true,
  avatar: true,
  nickname: true,
} satisfies Prisma.UserSelect;

const requestInclude = {
  sender: { select: publicUserSelect },
  receiver: { select: publicUserSelect },
} satisfies Prisma.FriendRequestInclude;

const friendInclude = {
  user: { select: publicUserSelect },
  friendUser: { select: publicUserSelect },
} satisfies Prisma.FriendInclude;

export type FriendRequestDetail = Prisma.FriendRequestGetPayload<{
  include: typeof requestInclude;
}>;
export type FriendDetail = Prisma.FriendGetPayload<{ include: typeof friendInclude }>;

@Injectable()
export class FriendRepository {
  constructor(private readonly prisma: PrismaService) {}

  findFriend(userId: string, friendUserId: string): Promise<FriendDetail | null> {
    const [firstUserId, secondUserId] = this.normalizePair(userId, friendUserId);
    return this.prisma.friend.findUnique({
      where: { userId_friendUserId: { userId: firstUserId, friendUserId: secondUserId } },
      include: friendInclude,
    });
  }

  listFriends(userId: string): Promise<FriendDetail[]> {
    return this.prisma.friend.findMany({
      where: { OR: [{ userId }, { friendUserId: userId }] },
      include: friendInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  findBlockBetween(userId: string, otherUserId: string) {
    return this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerUserId: userId, blockedUserId: otherUserId },
          { blockerUserId: otherUserId, blockedUserId: userId },
        ],
      },
    });
  }

  findDirectedRequest(
    senderUserId: string,
    receiverUserId: string,
  ): Promise<FriendRequestDetail | null> {
    return this.prisma.friendRequest.findUnique({
      where: { senderUserId_receiverUserId: { senderUserId, receiverUserId } },
      include: requestInclude,
    });
  }

  findRequestByRequestId(requestId: string): Promise<FriendRequestDetail | null> {
    return this.prisma.friendRequest.findUnique({ where: { requestId }, include: requestInclude });
  }

  listRequests(userId: string): Promise<FriendRequestDetail[]> {
    return this.prisma.friendRequest.findMany({
      where: { OR: [{ senderUserId: userId }, { receiverUserId: userId }] },
      include: requestInclude,
      orderBy: { updatedAt: 'desc' },
    });
  }

  createRequest(requestId: string, senderUserId: string, receiverUserId: string) {
    return this.prisma.friendRequest.create({
      data: { requestId, senderUserId, receiverUserId },
      include: requestInclude,
    });
  }

  updateRequest(id: string, status: FriendRequestStatus) {
    return this.prisma.friendRequest.update({
      where: { id },
      data: { status },
      include: requestInclude,
    });
  }

  async acceptRequest(request: FriendRequestDetail): Promise<FriendRequestDetail> {
    const [firstUserId, secondUserId] = this.normalizePair(
      request.senderUserId,
      request.receiverUserId,
    );
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.friendRequest.update({
        where: { id: request.id },
        data: { status: FriendRequestStatus.ACCEPTED },
        include: requestInclude,
      });
      await tx.friend.upsert({
        where: { userId_friendUserId: { userId: firstUserId, friendUserId: secondUserId } },
        create: { userId: firstUserId, friendUserId: secondUserId },
        update: {},
      });
      return updated;
    });
  }

  removeFriend(userId: string, otherUserId: string) {
    const [firstUserId, secondUserId] = this.normalizePair(userId, otherUserId);
    return this.prisma.friend.deleteMany({
      where: { userId: firstUserId, friendUserId: secondUserId },
    });
  }

  async blockUser(blockerUserId: string, blockedUserId: string) {
    const [firstUserId, secondUserId] = this.normalizePair(blockerUserId, blockedUserId);
    return this.prisma.$transaction(async (tx) => {
      const block = await tx.block.upsert({
        where: { blockerUserId_blockedUserId: { blockerUserId, blockedUserId } },
        create: { blockerUserId, blockedUserId },
        update: {},
      });
      await tx.friend.deleteMany({
        where: { userId: firstUserId, friendUserId: secondUserId },
      });
      await tx.friendRequest.updateMany({
        where: {
          status: FriendRequestStatus.PENDING,
          OR: [
            { senderUserId: blockerUserId, receiverUserId: blockedUserId },
            { senderUserId: blockedUserId, receiverUserId: blockerUserId },
          ],
        },
        data: { status: FriendRequestStatus.CANCELLED },
      });
      return block;
    });
  }

  unblockUser(blockerUserId: string, blockedUserId: string) {
    return this.prisma.block.deleteMany({ where: { blockerUserId, blockedUserId } });
  }

  private normalizePair(userId: string, friendUserId: string): [string, string] {
    return userId < friendUserId ? [userId, friendUserId] : [friendUserId, userId];
  }
}
