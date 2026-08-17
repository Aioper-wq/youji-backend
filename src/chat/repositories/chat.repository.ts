import { Injectable } from '@nestjs/common';
import {
  ConversationType,
  ExplorationSeriesStatus,
  FamilyMemberStatus,
  FamilyStatus,
  MessageStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const publicUserSelect = {
  id: true,
  userId: true,
  nickname: true,
  avatar: true,
} satisfies Prisma.UserSelect;

const messageInclude = {
  sender: { select: publicUserSelect },
  replyTo: { select: { id: true, messageId: true } },
  conversation: {
    select: {
      id: true,
      conversationId: true,
      type: true,
      familyId: true,
      directUserId: true,
      directPeerUserId: true,
      deletedAt: true,
    },
  },
} satisfies Prisma.MessageInclude;

const conversationInclude = {
  family: { select: { id: true, name: true, avatar: true } },
  members: {
    where: { deletedAt: null, leftAt: null },
    orderBy: { joinedAt: 'asc' },
    include: { user: { select: publicUserSelect } },
  },
  messages: {
    where: { deletedAt: null },
    take: 1,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      sender: { select: publicUserSelect },
      replyTo: { select: { id: true, messageId: true } },
    },
  },
} satisfies Prisma.ConversationInclude;

export type ConversationDetail = Prisma.ConversationGetPayload<{
  include: typeof conversationInclude;
}>;
export type MessageDetail = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

interface FamilyConversationMemberInput {
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'CHILD';
}

@Injectable()
export class ChatRepository {
  constructor(private readonly prisma: PrismaService) {}

  findConversationByConversationId(conversationId: string): Promise<ConversationDetail | null> {
    return this.prisma.conversation.findUnique({
      where: { conversationId },
      include: conversationInclude,
    });
  }

  findActiveDirect(firstUserId: string, secondUserId: string): Promise<ConversationDetail | null> {
    return this.prisma.conversation.findFirst({
      where: {
        type: ConversationType.DIRECT,
        directUserId: firstUserId,
        directPeerUserId: secondUserId,
        deletedAt: null,
      },
      include: conversationInclude,
    });
  }

  findActiveFamilyConversation(familyId: string): Promise<ConversationDetail | null> {
    return this.prisma.conversation.findFirst({
      where: { type: ConversationType.FAMILY, familyId, deletedAt: null },
      include: conversationInclude,
    });
  }

  listConversationsForUser(userId: string): Promise<ConversationDetail[]> {
    return this.prisma.conversation.findMany({
      where: {
        deletedAt: null,
        members: { some: { userId, deletedAt: null, leftAt: null } },
      },
      include: conversationInclude,
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    });
  }

  listConversationIdsForUser(userId: string): Promise<Array<{ conversationId: string }>> {
    return this.prisma.conversation.findMany({
      where: {
        deletedAt: null,
        members: { some: { userId, deletedAt: null, leftAt: null } },
      },
      select: { conversationId: true },
    });
  }

  createDirect(
    conversationId: string,
    firstUserId: string,
    secondUserId: string,
  ): Promise<ConversationDetail> {
    return this.prisma.conversation.create({
      data: {
        conversationId,
        type: ConversationType.DIRECT,
        directUserId: firstUserId,
        directPeerUserId: secondUserId,
        members: { create: [{ userId: firstUserId }, { userId: secondUserId }] },
      },
      include: conversationInclude,
    });
  }

  createFamily(
    conversationId: string,
    familyId: string,
    members: FamilyConversationMemberInput[],
  ): Promise<ConversationDetail> {
    return this.prisma.conversation.create({
      data: {
        conversationId,
        type: ConversationType.FAMILY,
        familyId,
        members: {
          create: members.map((member) => ({ userId: member.userId, role: member.role })),
        },
      },
      include: conversationInclude,
    });
  }

  findActiveFamilyWithMembers(familyId: string) {
    return this.prisma.family.findFirst({
      where: { id: familyId, status: FamilyStatus.ACTIVE, deletedAt: null },
      select: {
        id: true,
        name: true,
        members: {
          where: { status: FamilyMemberStatus.ACTIVE, deletedAt: null },
          select: { userId: true, role: true },
        },
      },
    });
  }

  findActiveMember(conversationId: string, userId: string) {
    return this.prisma.conversationMember.findFirst({
      where: { conversationId, userId, deletedAt: null, leftAt: null },
    });
  }

  upsertFamilyMember(
    conversationId: string,
    userId: string,
    role: FamilyConversationMemberInput['role'],
  ) {
    return this.prisma.conversationMember.upsert({
      where: { conversationId_userId: { conversationId, userId } },
      create: { conversationId, userId, role },
      update: { role, leftAt: null, deletedAt: null, joinedAt: new Date() },
    });
  }

  leaveFamilyMember(conversationId: string, userId: string) {
    return this.prisma.conversationMember.updateMany({
      where: { conversationId, userId, deletedAt: null, leftAt: null },
      data: { leftAt: new Date(), deletedAt: new Date() },
    });
  }

  createMessage(data: Prisma.MessageUncheckedCreateInput): Promise<MessageDetail> {
    return this.prisma.$transaction(async (transaction) => {
      const message = await transaction.message.create({ data });
      await transaction.conversation.update({
        where: { id: data.conversationId },
        data: { updatedAt: new Date() },
      });
      return transaction.message.findUniqueOrThrow({
        where: { id: message.id },
        include: messageInclude,
      });
    });
  }

  findMessageByMessageId(messageId: string): Promise<MessageDetail | null> {
    return this.prisma.message.findUnique({ where: { messageId }, include: messageInclude });
  }

  listMessagesForMember(
    conversationId: string,
    userId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<MessageDetail[]> {
    return this.prisma.message.findMany({
      where: {
        conversationId,
        deletedAt: null,
        userStates: { none: { userId } },
      },
      ...(cursor ? { cursor: { messageId: cursor }, skip: 1 } : {}),
      take: limit + 1,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: messageInclude,
    });
  }

  findLastVisibleMessage(conversationId: string, userId: string): Promise<MessageDetail | null> {
    return this.prisma.message.findFirst({
      where: {
        conversationId,
        deletedAt: null,
        userStates: { none: { userId } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: messageInclude,
    });
  }

  countUnread(conversationId: string, userId: string, lastReadAt: Date | null): Promise<number> {
    return this.prisma.message.count({
      where: {
        conversationId,
        status: MessageStatus.SENT,
        deletedAt: null,
        ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
        OR: [{ senderUserId: null }, { senderUserId: { not: userId } }],
        userStates: { none: { userId } },
      },
    });
  }

  markRead(conversationId: string, userId: string, messageId: string) {
    return this.prisma.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId } },
      data: { lastReadMessageId: messageId, lastReadAt: new Date() },
    });
  }

  hideMessage(messageId: string, userId: string) {
    return this.prisma.messageUserState.upsert({
      where: { messageId_userId: { messageId, userId } },
      create: { messageId, userId },
      update: {},
    });
  }

  recallMessage(id: string): Promise<MessageDetail> {
    return this.prisma.$transaction(async (transaction) => {
      const message = await transaction.message.update({
        where: { id },
        data: {
          status: MessageStatus.RECALLED,
          textContent: null,
          payloadJson: Prisma.JsonNull,
        },
      });
      await transaction.conversation.update({
        where: { id: message.conversationId },
        data: { updatedAt: new Date() },
      });
      return transaction.message.findUniqueOrThrow({ where: { id }, include: messageInclude });
    });
  }

  findUserBadgeSource(userId: string, userBadgeId: string) {
    return this.prisma.userBadge.findFirst({
      where: { userId, userBadgeId },
      include: { badge: true, explorer: { select: { name: true } } },
    });
  }

  findPublishedSeriesSource(seriesId: string) {
    return this.prisma.explorationSeries.findFirst({
      where: {
        seriesId,
        status: ExplorationSeriesStatus.PUBLISHED,
        deletedAt: null,
      },
      select: {
        seriesId: true,
        name: true,
        subtitle: true,
        cover: true,
        status: true,
      },
    });
  }
}
