import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConversationType, FamilyRole, MessageStatus, MessageType, Prisma } from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { FamiliesService } from '../families/families.service';
import { FamilyRepository } from '../families/repositories/family.repository';
import { FriendsService } from '../friends/friends.service';
import { MediaService } from '../media/media.service';
import { RecordRepository } from '../records/repositories/record.repository';
import { RecordsService } from '../records/records.service';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { TicketRepository } from '../tickets/repositories/ticket.repository';
import { TicketsService } from '../tickets/tickets.service';
import { UserRepository } from '../users/repositories/user.repository';
import { ChatRealtimeEventsService } from './chat-realtime-events.service';
import { ListMessagesQueryDto } from './dto/list-messages-query.dto';
import { ReadConversationDto } from './dto/read-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';
import {
  ChatRepository,
  type ConversationDetail,
  type MessageDetail,
} from './repositories/chat.repository';

const CARD_TYPES = new Set<MessageType>([
  MessageType.TASK_CARD,
  MessageType.RECORD_CARD,
  MessageType.TICKET_CARD,
  MessageType.BADGE_CARD,
  MessageType.SERIES_CARD,
]);

export type FamilySystemEvent =
  | 'FAMILY_MEMBER_JOINED'
  | 'FAMILY_MEMBER_LEFT'
  | 'TRIP_CREATED'
  | 'TRIP_DATE_CHANGED'
  | 'TRIP_POSTPONED'
  | 'TRIP_CANCELLED'
  | 'TRIP_STARTED'
  | 'TRIP_COMPLETED';

export interface MessageResponse {
  message_id: string;
  conversation_id: string;
  sender: { user_id: string; nickname: string; avatar: string | null } | null;
  type: MessageType;
  text_content: string | null;
  payload: unknown;
  reply_to_message_id: string | null;
  status: MessageStatus;
  created_at: Date;
  updated_at: Date;
}

export interface ConversationResponse {
  conversation_id: string;
  type: ConversationType;
  other_user: { user_id: string; nickname: string; avatar: string | null } | null;
  family: { family_id: string; name: string; avatar: string | null } | null;
  last_message: MessageResponse | null;
  last_message_at: Date | null;
  unread_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface MessagePageResponse {
  items: MessageResponse[];
  next_cursor: string | null;
}

type MessageResponseInput = Pick<
  MessageDetail,
  | 'messageId'
  | 'conversationId'
  | 'senderUserId'
  | 'type'
  | 'textContent'
  | 'payloadJson'
  | 'status'
  | 'createdAt'
  | 'updatedAt'
> & {
  sender: MessageDetail['sender'];
  replyTo: MessageDetail['replyTo'];
};

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly chatRepository: ChatRepository,
    private readonly familyRepository: FamilyRepository,
    @Inject(forwardRef(() => FamiliesService))
    private readonly familiesService: FamiliesService,
    private readonly friendsService: FriendsService,
    private readonly userRepository: UserRepository,
    @Inject(forwardRef(() => RecordsService))
    private readonly recordsService: RecordsService,
    private readonly recordRepository: RecordRepository,
    @Inject(forwardRef(() => TicketsService))
    private readonly ticketsService: TicketsService,
    private readonly ticketRepository: TicketRepository,
    private readonly taskRepository: TaskRepository,
    @Inject(forwardRef(() => MediaService))
    private readonly mediaService: MediaService,
    private readonly realtimeEvents: ChatRealtimeEventsService,
  ) {}

  async listConversations(userId: string): Promise<ConversationResponse[]> {
    const conversations = await this.chatRepository.listConversationsForUser(userId);
    return Promise.all(
      conversations.map((conversation) => this.toConversationResponse(conversation, userId)),
    );
  }

  async listConversationIdsForRealtime(userId: string): Promise<string[]> {
    const conversations = await this.chatRepository.listConversationIdsForUser(userId);
    return conversations.map((conversation) => conversation.conversationId);
  }

  async getConversation(userId: string, conversationId: string): Promise<ConversationResponse> {
    const [conversation] = await this.requireConversationMember(userId, conversationId);
    return this.toConversationResponse(conversation, userId);
  }

  async assertCanSendToConversation(userId: string, conversationId: string): Promise<void> {
    const [conversation] = await this.requireConversationMember(userId, conversationId);
    await this.assertCanSend(conversation, userId);
  }

  async createDirectConversation(
    userId: string,
    targetPublicUserId: string,
  ): Promise<ConversationResponse> {
    const target = await this.userRepository.findActiveByUserId(targetPublicUserId);
    if (!target || target.status !== 'ACTIVE') {
      throw new NotFoundException('目标用户不存在或不可用');
    }
    if (target.id === userId) {
      throw new BadRequestException('不能与自己创建私聊');
    }
    await this.assertDirectUsersCanChat(userId, target.id);
    const [firstUserId, secondUserId] = this.normalizePair(userId, target.id);
    const existing = await this.chatRepository.findActiveDirect(firstUserId, secondUserId);
    if (existing) {
      return this.toConversationResponse(existing, userId);
    }

    try {
      const conversation = await this.chatRepository.createDirect(
        generatePublicId('conversation'),
        firstUserId,
        secondUserId,
      );
      return this.toConversationResponse(conversation, userId);
    } catch (error: unknown) {
      if (this.isUniqueConflict(error)) {
        const concurrent = await this.chatRepository.findActiveDirect(firstUserId, secondUserId);
        if (concurrent) {
          return this.toConversationResponse(concurrent, userId);
        }
      }
      throw error;
    }
  }

  async getCurrentFamilyConversation(userId: string): Promise<ConversationResponse> {
    const family = await this.familyRepository.findCurrentByUserId(userId);
    if (!family) {
      throw new NotFoundException('当前未加入家庭');
    }
    const conversation = await this.getOrCreateFamilyConversation(family.id);
    return this.toConversationResponse(conversation, userId);
  }

  async listMessages(
    userId: string,
    conversationId: string,
    query: ListMessagesQueryDto,
  ): Promise<MessagePageResponse> {
    const [conversation] = await this.requireConversationMember(userId, conversationId);
    const limit = query.limit ?? 30;
    if (query.cursor) {
      const cursor = await this.requireMessage(query.cursor);
      if (cursor.conversationId !== conversation.id) {
        throw new BadRequestException('分页游标不属于当前会话');
      }
    }
    const messages = await this.chatRepository.listMessagesForMember(
      conversation.id,
      userId,
      query.cursor,
      limit,
    );
    const hasNext = messages.length > limit;
    const page = hasNext ? messages.slice(0, limit) : messages;
    return {
      items: page.map((message) => this.toMessageResponse(message)),
      next_cursor: hasNext ? (page.at(-1)?.messageId ?? null) : null,
    };
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ): Promise<MessageResponse> {
    const [conversation] = await this.requireConversationMember(userId, conversationId);
    await this.assertCanSend(conversation, userId);
    const replyToMessageId = await this.resolveReplyToMessageId(
      conversation.id,
      dto.reply_to_message_id,
    );
    const content = await this.resolveMessageContent(userId, conversation.conversationId, dto);
    const message = await this.chatRepository.createMessage({
      messageId: generatePublicId('message'),
      conversationId: conversation.id,
      senderUserId: userId,
      type: dto.type,
      ...(content.textContent ? { textContent: content.textContent } : {}),
      ...(content.payloadJson ? { payloadJson: content.payloadJson } : {}),
      ...(content.mediaAssetId ? { mediaAssetId: content.mediaAssetId } : {}),
      ...(replyToMessageId ? { replyToMessageId } : {}),
    });
    const response = this.toMessageResponse(message);
    this.realtimeEvents.publish({
      type: 'message:new',
      conversation_id: conversation.conversationId,
      message: response,
    });
    this.realtimeEvents.publish({
      type: 'conversation:updated',
      conversation_id: conversation.conversationId,
      updated_at: response.created_at,
    });
    return response;
  }

  async hideMessage(userId: string, messageId: string): Promise<{ hidden: true }> {
    const message = await this.requireMessage(messageId);
    await this.assertConversationMemberById(userId, message.conversationId);
    await this.chatRepository.hideMessage(message.id, userId);
    return { hidden: true };
  }

  async recallMessage(userId: string, messageId: string): Promise<MessageResponse> {
    const message = await this.requireMessage(messageId);
    await this.assertConversationMemberById(userId, message.conversationId);
    if (message.senderUserId !== userId || message.type === MessageType.SYSTEM) {
      throw new ForbiddenException('只有普通消息发送者可以撤回消息');
    }
    if (message.status !== MessageStatus.SENT || message.deletedAt) {
      throw new ConflictException('该消息当前不能撤回');
    }
    if (Date.now() - message.createdAt.getTime() > 2 * 60 * 1000) {
      throw new ConflictException('消息发送超过 2 分钟，不能撤回');
    }
    const recalled = await this.chatRepository.recallMessage(message.id);
    const response = this.toMessageResponse(recalled);
    this.realtimeEvents.publish({
      type: 'message:recalled',
      conversation_id: recalled.conversation.conversationId,
      message: response,
    });
    this.realtimeEvents.publish({
      type: 'conversation:updated',
      conversation_id: recalled.conversation.conversationId,
      updated_at: response.updated_at,
    });
    return response;
  }

  async markRead(
    userId: string,
    conversationId: string,
    dto: ReadConversationDto,
  ): Promise<{ conversation_id: string; message_id: string; read_at: Date }> {
    const [conversation] = await this.requireConversationMember(userId, conversationId);
    const message = await this.requireMessage(dto.message_id);
    if (message.conversationId !== conversation.id) {
      throw new BadRequestException('消息不属于当前会话');
    }
    const member = await this.chatRepository.markRead(conversation.id, userId, message.id);
    const response = {
      conversation_id: conversation.conversationId,
      message_id: message.messageId,
      read_at: member.lastReadAt as Date,
    };
    const user = await this.userRepository.findById(userId);
    if (user) {
      this.realtimeEvents.publish({
        type: 'conversation:read',
        conversation_id: conversation.conversationId,
        user_id: user.userId,
        message_id: message.messageId,
      });
    }
    return response;
  }

  async publishFamilyMemberJoined(
    familyId: string,
    userId: string,
    role: FamilyRole,
  ): Promise<void> {
    const conversation = await this.getOrCreateFamilyConversation(familyId);
    await this.chatRepository.upsertFamilyMember(conversation.id, userId, role);
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('家庭成员不存在或不可用');
    }
    await this.publishSystemMessage(conversation, {
      event: 'FAMILY_MEMBER_JOINED',
      user_id: user.userId,
      role,
    });
  }

  async publishFamilyMemberLeft(familyId: string, userId: string): Promise<void> {
    const conversation = await this.chatRepository.findActiveFamilyConversation(familyId);
    if (!conversation) {
      return;
    }
    const user = await this.userRepository.findById(userId);
    await this.chatRepository.leaveFamilyMember(conversation.id, userId);
    if (user) {
      this.realtimeEvents.publish({
        type: 'conversation:access_revoked',
        conversation_id: conversation.conversationId,
        user_id: user.userId,
      });
    }
    await this.publishSystemMessage(conversation, {
      event: 'FAMILY_MEMBER_LEFT',
      user_id: user?.userId ?? null,
    });
  }

  async publishFamilyTripEvent(
    familyId: string,
    event: FamilySystemEvent,
    snapshot: Record<string, string | null>,
  ): Promise<void> {
    const conversation = await this.getOrCreateFamilyConversation(familyId);
    await this.publishSystemMessage(conversation, { event, ...snapshot });
  }

  async notifyFamilyTripEventBestEffort(
    familyId: string | null,
    event: FamilySystemEvent,
    snapshot: Record<string, string | null>,
  ): Promise<void> {
    if (!familyId) {
      return;
    }
    try {
      await this.publishFamilyTripEvent(familyId, event, snapshot);
    } catch (error: unknown) {
      this.logger.warn({
        familyId,
        event,
        error: error instanceof Error ? error.message : 'unknown',
      });
    }
  }

  private async getOrCreateFamilyConversation(familyId: string): Promise<ConversationDetail> {
    const existing = await this.chatRepository.findActiveFamilyConversation(familyId);
    if (existing) {
      return existing;
    }
    const family = await this.chatRepository.findActiveFamilyWithMembers(familyId);
    if (!family) {
      throw new NotFoundException('家庭不存在或已失效');
    }
    try {
      return await this.chatRepository.createFamily(
        generatePublicId('conversation'),
        family.id,
        family.members.map((member) => ({ userId: member.userId, role: member.role })),
      );
    } catch (error: unknown) {
      if (this.isUniqueConflict(error)) {
        const concurrent = await this.chatRepository.findActiveFamilyConversation(familyId);
        if (concurrent) {
          return concurrent;
        }
      }
      throw error;
    }
  }

  private async publishSystemMessage(
    conversation: ConversationDetail,
    payload: Record<string, string | null>,
  ): Promise<void> {
    const message = await this.chatRepository.createMessage({
      messageId: generatePublicId('message'),
      conversationId: conversation.id,
      type: MessageType.SYSTEM,
      payloadJson: { ...payload, snapshot_at: new Date().toISOString() },
    });
    this.realtimeEvents.publish({
      type: 'message:new',
      conversation_id: conversation.conversationId,
      message: this.toMessageResponse(message),
    });
    this.realtimeEvents.publish({
      type: 'conversation:updated',
      conversation_id: conversation.conversationId,
      updated_at: message.createdAt,
    });
  }

  private async requireConversationMember(
    userId: string,
    conversationId: string,
  ): Promise<[ConversationDetail, Awaited<ReturnType<ChatRepository['findActiveMember']>>]> {
    const conversation = await this.chatRepository.findConversationByConversationId(conversationId);
    if (!conversation || conversation.deletedAt) {
      throw new NotFoundException('会话不存在或已删除');
    }
    const member = await this.assertConversationMemberById(userId, conversation.id);
    if (conversation.type === ConversationType.FAMILY && conversation.familyId) {
      await this.familiesService.assertActiveMembership(conversation.familyId, userId);
    }
    return [conversation, member];
  }

  private async assertConversationMemberById(userId: string, conversationId: string) {
    const member = await this.chatRepository.findActiveMember(conversationId, userId);
    if (!member) {
      throw new ForbiddenException('无权访问该会话');
    }
    return member;
  }

  private async assertCanSend(conversation: ConversationDetail, userId: string): Promise<void> {
    if (conversation.type === ConversationType.FAMILY) {
      if (!conversation.familyId) {
        throw new ConflictException('家庭会话缺少家庭关联');
      }
      const membership = await this.familiesService.assertActiveMembership(
        conversation.familyId,
        userId,
      );
      const chatEnabledRoles: FamilyRole[] = [
        FamilyRole.OWNER,
        FamilyRole.ADMIN,
        FamilyRole.MEMBER,
      ];
      if (!chatEnabledRoles.includes(membership.role)) {
        throw new ForbiddenException('当前家庭角色不能发送聊天消息');
      }
      return;
    }
    const otherUserId =
      conversation.directUserId === userId
        ? conversation.directPeerUserId
        : conversation.directUserId;
    if (!otherUserId) {
      throw new ConflictException('私聊会话成员异常');
    }
    await this.assertDirectUsersCanChat(userId, otherUserId);
  }

  private async assertDirectUsersCanChat(userId: string, otherUserId: string): Promise<void> {
    if (await this.friendsService.isBlocked(userId, otherUserId)) {
      throw new ForbiddenException('双方存在拉黑关系，不能发送私聊消息');
    }
    if (!(await this.friendsService.isFriend(userId, otherUserId))) {
      throw new ForbiddenException('仅已接受的好友可以私聊');
    }
  }

  private async resolveReplyToMessageId(
    conversationId: string,
    replyToPublicMessageId: string | undefined,
  ): Promise<string | undefined> {
    if (!replyToPublicMessageId) {
      return undefined;
    }
    const replyTo = await this.requireMessage(replyToPublicMessageId);
    if (replyTo.conversationId !== conversationId || replyTo.status === MessageStatus.RECALLED) {
      throw new BadRequestException('回复目标不属于当前会话或已撤回');
    }
    return replyTo.id;
  }

  private async resolveMessageContent(
    userId: string,
    conversationId: string,
    dto: SendMessageDto,
  ): Promise<{
    textContent?: string;
    payloadJson?: Prisma.InputJsonObject;
    mediaAssetId?: string;
  }> {
    if (dto.type === MessageType.SYSTEM) {
      throw new ForbiddenException('SYSTEM 消息只能由服务端创建');
    }
    if (dto.type === MessageType.TEXT) {
      const content = dto.content?.trim();
      if (!content) {
        throw new BadRequestException('TEXT 消息内容不能为空');
      }
      if (/<[^>]+>/.test(content)) {
        throw new BadRequestException('TEXT 消息仅支持纯文本，不接受 HTML 标签');
      }
      if (dto.target_id || dto.media_id) {
        throw new BadRequestException('TEXT 消息不能携带卡片或图片载荷');
      }
      return { textContent: content };
    }
    if (dto.type === MessageType.IMAGE) {
      if (!dto.media_id || dto.target_id || dto.content) {
        throw new BadRequestException(
          'IMAGE 消息必须提交已完成的 CHAT media_id，且不能携带正文或卡片',
        );
      }
      const image = await this.mediaService.buildChatImagePayload(
        userId,
        conversationId,
        dto.media_id,
      );
      return {
        payloadJson: image.payload as Prisma.InputJsonObject,
        mediaAssetId: image.mediaAssetId,
      };
    }
    if (!CARD_TYPES.has(dto.type) || !dto.target_id || dto.content || dto.media_id) {
      throw new BadRequestException('卡片消息必须只提交 type 与 target_id');
    }
    return { payloadJson: await this.buildCardSnapshot(userId, dto.type, dto.target_id) };
  }

  private async buildCardSnapshot(
    userId: string,
    type: MessageType,
    targetId: string,
  ): Promise<Prisma.InputJsonObject> {
    const snapshotAt = new Date().toISOString();
    switch (type) {
      case MessageType.TASK_CARD: {
        const task = await this.taskRepository.findPublishedByTaskId(targetId);
        if (!task) throw new NotFoundException('任务不存在或未发布');
        return {
          target_type: 'TASK',
          target_id: task.taskId,
          title: task.title,
          subtitle: task.subtitle,
          cover: task.cover,
          status: task.status,
          snapshot_at: snapshotAt,
        };
      }
      case MessageType.RECORD_CARD: {
        await this.recordsService.getRecord(userId, targetId);
        const record = await this.recordRepository.findActiveByRecordId(targetId);
        if (!record) throw new NotFoundException('探索记录不存在或已删除');
        return {
          target_type: 'RECORD',
          target_id: record.recordId,
          title: record.title,
          subtitle: record.place.name,
          status: 'PRIVATE_SOURCE',
          snapshot_at: snapshotAt,
        };
      }
      case MessageType.TICKET_CARD: {
        await this.ticketsService.getTicket(userId, targetId);
        const ticket = await this.ticketRepository.findActiveByTicketId(targetId);
        if (!ticket) throw new NotFoundException('数字票根不存在或已删除');
        return {
          target_type: 'TICKET',
          target_id: ticket.ticketId,
          title: ticket.title,
          subtitle: ticket.subtitle,
          status: ticket.ticketStyle,
          snapshot_at: snapshotAt,
        };
      }
      case MessageType.BADGE_CARD: {
        const badge = await this.chatRepository.findUserBadgeSource(userId, targetId);
        if (!badge) throw new NotFoundException('个人徽章不存在');
        return {
          target_type: 'BADGE',
          target_id: badge.userBadgeId,
          title: badge.badge.name,
          subtitle: badge.badge.description,
          cover: badge.badge.cover ?? badge.badge.icon,
          status: badge.badge.rarity,
          snapshot_at: snapshotAt,
        };
      }
      case MessageType.SERIES_CARD: {
        const series = await this.chatRepository.findPublishedSeriesSource(targetId);
        if (!series) throw new NotFoundException('探索系列不存在或未发布');
        return {
          target_type: 'SERIES',
          target_id: series.seriesId,
          title: series.name,
          subtitle: series.subtitle,
          cover: series.cover,
          status: series.status,
          snapshot_at: snapshotAt,
        };
      }
      default:
        throw new BadRequestException('不支持的卡片类型');
    }
  }

  private async requireMessage(messageId: string): Promise<MessageDetail> {
    const message = await this.chatRepository.findMessageByMessageId(messageId);
    if (!message || message.deletedAt) {
      throw new NotFoundException('消息不存在或已删除');
    }
    return message;
  }

  private async toConversationResponse(
    conversation: ConversationDetail,
    userId: string,
  ): Promise<ConversationResponse> {
    const member = conversation.members.find((item) => item.userId === userId);
    if (!member) {
      throw new ForbiddenException('无权访问该会话');
    }
    const otherUser =
      conversation.type === ConversationType.DIRECT
        ? (conversation.members.find((item) => item.userId !== userId)?.user ?? null)
        : null;
    const lastMessage = await this.chatRepository.findLastVisibleMessage(conversation.id, userId);
    return {
      conversation_id: conversation.conversationId,
      type: conversation.type,
      other_user: otherUser
        ? { user_id: otherUser.userId, nickname: otherUser.nickname, avatar: otherUser.avatar }
        : null,
      family: conversation.family
        ? {
            family_id: conversation.family.id,
            name: conversation.family.name,
            avatar: conversation.family.avatar,
          }
        : null,
      last_message: lastMessage
        ? this.toMessageResponse({ ...lastMessage, conversationId: conversation.id })
        : null,
      last_message_at: lastMessage?.createdAt ?? null,
      unread_count: await this.chatRepository.countUnread(
        conversation.id,
        userId,
        member.lastReadAt,
      ),
      created_at: conversation.createdAt,
      updated_at: conversation.updatedAt,
    };
  }

  private toMessageResponse(message: MessageResponseInput): MessageResponse {
    const recalled = message.status === MessageStatus.RECALLED;
    return {
      message_id: message.messageId,
      conversation_id: message.conversationId,
      sender: message.sender
        ? {
            user_id: message.sender.userId,
            nickname: message.sender.nickname,
            avatar: message.sender.avatar,
          }
        : null,
      type: message.type,
      text_content: recalled ? null : message.textContent,
      payload: recalled ? null : message.payloadJson,
      reply_to_message_id: message.replyTo?.messageId ?? null,
      status: message.status,
      created_at: message.createdAt,
      updated_at: message.updatedAt,
    };
  }

  private assertObjectKey(value: string, field: string): void {
    const key = value.trim();
    if (
      !key ||
      key.startsWith('/') ||
      key.startsWith('~') ||
      key.includes('\\') ||
      key.includes('..') ||
      /^[a-z][a-z0-9+.-]*:/i.test(key)
    ) {
      throw new BadRequestException(`${field} 必须是安全的 COS object_key，不能使用本机路径或 URL`);
    }
  }

  private normalizePair(userId: string, otherUserId: string): [string, string] {
    return userId < otherUserId ? [userId, otherUserId] : [otherUserId, userId];
  }

  private isUniqueConflict(error: unknown): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
  }
}
