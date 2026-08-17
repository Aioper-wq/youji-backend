import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ConversationType,
  FamilyRole,
  MessageStatus,
  MessageType,
  UserRole,
  UserStatus,
} from '@prisma/client';

import type { ChatRealtimeEventsService } from '../src/chat/chat-realtime-events.service';
import { ChatService } from '../src/chat/chat.service';
import type {
  ChatRepository,
  ConversationDetail,
  MessageDetail,
} from '../src/chat/repositories/chat.repository';
import type { FamiliesService } from '../src/families/families.service';
import type { FamilyRepository } from '../src/families/repositories/family.repository';
import type { FriendsService } from '../src/friends/friends.service';
import type { MediaService } from '../src/media/media.service';
import type { RecordRepository } from '../src/records/repositories/record.repository';
import type { RecordsService } from '../src/records/records.service';
import type { TaskRepository } from '../src/tasks/repositories/task.repository';
import type { TicketRepository } from '../src/tickets/repositories/ticket.repository';
import type { TicketsService } from '../src/tickets/tickets.service';
import type { UserRepository } from '../src/users/repositories/user.repository';

const userAId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const userBId = '1e384cb5-8018-446d-9baa-1c2031d714b2';
const userAPublicId = 'YJ23AEF190B21991E1C';
const userBPublicId = 'YJ23AEF190B21991E1D';
const conversationPublicId = 'conversation_1234567890ABCDEF';

const publicUser = (id: string, userId: string) => ({
  id,
  userId,
  nickname: userId === userAPublicId ? '探索者 A' : '探索者 B',
  avatar: null,
});

const activeUser = (id: string, userId: string) => ({
  ...publicUser(id, userId),
  phone: null,
  email: null,
  passwordHash: '$argon2id$test',
  avatarMediaAssetId: null,
  signature: null,
  status: UserStatus.ACTIVE,
  role: UserRole.USER,
  currentFamilyId: null,
  createdAt: new Date('2026-08-17T00:00:00.000Z'),
  updatedAt: new Date('2026-08-17T00:00:00.000Z'),
  lastLoginAt: null,
  deletedAt: null,
});

const conversation = (overrides: Partial<Record<string, unknown>> = {}): ConversationDetail =>
  ({
    id: '2e384cb5-8018-446d-9baa-1c2031d714b2',
    conversationId: conversationPublicId,
    type: ConversationType.DIRECT,
    familyId: null,
    directUserId: userAId,
    directPeerUserId: userBId,
    createdAt: new Date('2026-08-17T00:00:00.000Z'),
    updatedAt: new Date('2026-08-17T00:00:00.000Z'),
    deletedAt: null,
    family: null,
    members: [
      {
        id: '3e384cb5-8018-446d-9baa-1c2031d714b2',
        conversationId: '2e384cb5-8018-446d-9baa-1c2031d714b2',
        userId: userAId,
        role: null,
        lastReadMessageId: null,
        lastReadAt: null,
        joinedAt: new Date('2026-08-17T00:00:00.000Z'),
        leftAt: null,
        muted: false,
        deletedAt: null,
        user: publicUser(userAId, userAPublicId),
      },
      {
        id: '4e384cb5-8018-446d-9baa-1c2031d714b2',
        conversationId: '2e384cb5-8018-446d-9baa-1c2031d714b2',
        userId: userBId,
        role: null,
        lastReadMessageId: null,
        lastReadAt: null,
        joinedAt: new Date('2026-08-17T00:00:00.000Z'),
        leftAt: null,
        muted: false,
        deletedAt: null,
        user: publicUser(userBId, userBPublicId),
      },
    ],
    messages: [],
    ...overrides,
  }) as ConversationDetail;

const message = (overrides: Partial<Record<string, unknown>> = {}): MessageDetail =>
  ({
    id: '5e384cb5-8018-446d-9baa-1c2031d714b2',
    messageId: 'message_1234567890ABCDEF12345',
    conversationId: '2e384cb5-8018-446d-9baa-1c2031d714b2',
    senderUserId: userAId,
    type: MessageType.TEXT,
    textContent: '你好，游记',
    payloadJson: null,
    replyToMessageId: null,
    status: MessageStatus.SENT,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    sender: publicUser(userAId, userAPublicId),
    replyTo: null,
    conversation: {
      id: '2e384cb5-8018-446d-9baa-1c2031d714b2',
      conversationId: conversationPublicId,
      type: ConversationType.DIRECT,
      familyId: null,
      directUserId: userAId,
      directPeerUserId: userBId,
      deletedAt: null,
    },
    ...overrides,
  }) as MessageDetail;

describe('ChatService', () => {
  const chatRepository = {
    listConversationsForUser: jest.fn(),
    findConversationByConversationId: jest.fn(),
    findActiveDirect: jest.fn(),
    createDirect: jest.fn(),
    findActiveFamilyConversation: jest.fn(),
    findActiveFamilyWithMembers: jest.fn(),
    createFamily: jest.fn(),
    findActiveMember: jest.fn(),
    listMessagesForMember: jest.fn(),
    findLastVisibleMessage: jest.fn(),
    countUnread: jest.fn(),
    createMessage: jest.fn(),
    findMessageByMessageId: jest.fn(),
    hideMessage: jest.fn(),
    recallMessage: jest.fn(),
    markRead: jest.fn(),
    upsertFamilyMember: jest.fn(),
    leaveFamilyMember: jest.fn(),
    findUserBadgeSource: jest.fn(),
  } as unknown as ChatRepository;
  const familyRepository = { findCurrentByUserId: jest.fn() } as unknown as FamilyRepository;
  const familiesService = { assertActiveMembership: jest.fn() } as unknown as FamiliesService;
  const friendsService = { isBlocked: jest.fn(), isFriend: jest.fn() } as unknown as FriendsService;
  const userRepository = {
    findActiveByUserId: jest.fn(),
    findById: jest.fn(),
  } as unknown as UserRepository;
  const recordsService = { getRecord: jest.fn() } as unknown as RecordsService;
  const recordRepository = { findActiveByRecordId: jest.fn() } as unknown as RecordRepository;
  const ticketsService = { getTicket: jest.fn() } as unknown as TicketsService;
  const ticketRepository = { findActiveByTicketId: jest.fn() } as unknown as TicketRepository;
  const taskRepository = { findPublishedByTaskId: jest.fn() } as unknown as TaskRepository;
  const mediaService = { buildChatImagePayload: jest.fn() } as unknown as MediaService;
  const realtimeEvents = { publish: jest.fn() } as unknown as ChatRealtimeEventsService;
  let service: ChatService;
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    service = new ChatService(
      chatRepository,
      familyRepository,
      familiesService,
      friendsService,
      userRepository,
      recordsService,
      recordRepository,
      ticketsService,
      ticketRepository,
      taskRepository,
      mediaService,
      realtimeEvents,
    );
    jest.mocked(chatRepository.findLastVisibleMessage).mockResolvedValue(null);
    jest.mocked(chatRepository.countUnread).mockResolvedValue(0);
    jest.mocked(chatRepository.findActiveMember).mockResolvedValue({ id: 'member-id' } as never);
    jest.mocked(friendsService.isBlocked).mockResolvedValue(false);
    jest.mocked(friendsService.isFriend).mockResolvedValue(true);
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('returns an existing direct conversation idempotently for accepted friends', async () => {
    jest
      .mocked(userRepository.findActiveByUserId)
      .mockResolvedValue(activeUser(userBId, userBPublicId));
    jest.mocked(chatRepository.findActiveDirect).mockResolvedValue(conversation());

    await expect(service.createDirectConversation(userAId, userBPublicId)).resolves.toMatchObject({
      conversation_id: conversationPublicId,
      other_user: { user_id: userBPublicId },
    });
    expect(chatRepository.createDirect).not.toHaveBeenCalled();
  });

  it('rejects direct conversation creation for non-friends or blocked users', async () => {
    jest
      .mocked(userRepository.findActiveByUserId)
      .mockResolvedValue(activeUser(userBId, userBPublicId));
    jest.mocked(friendsService.isFriend).mockResolvedValue(false);
    await expect(service.createDirectConversation(userAId, userBPublicId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    jest.mocked(friendsService.isFriend).mockResolvedValue(true);
    jest.mocked(friendsService.isBlocked).mockResolvedValue(true);
    await expect(service.createDirectConversation(userAId, userBPublicId)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('stores plain TEXT and emits one persisted realtime message event', async () => {
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(conversation());
    jest
      .mocked(chatRepository.createMessage)
      .mockResolvedValue(message({ textContent: '纯文本消息' }));

    await expect(
      service.sendMessage(userAId, conversationPublicId, {
        type: MessageType.TEXT,
        content: '  纯文本消息  ',
      }),
    ).resolves.toMatchObject({ text_content: '纯文本消息', status: MessageStatus.SENT });
    expect(chatRepository.createMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.TEXT, textContent: '纯文本消息' }),
    );
    expect(realtimeEvents.publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'message:new', conversation_id: conversationPublicId }),
    );
  });

  it('stores IMAGE messages from a ready CHAT media id instead of a client object key', async () => {
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(conversation());
    jest.mocked(mediaService.buildChatImagePayload).mockResolvedValue({
      mediaAssetId: '6e384cb5-8018-446d-9baa-1c2031d714b2',
      payload: {
        target_type: 'IMAGE',
        media_id: 'media_1234567890ABCDEF',
        snapshot_at: new Date().toISOString(),
      },
    });
    jest
      .mocked(chatRepository.createMessage)
      .mockResolvedValue(message({ type: MessageType.IMAGE, textContent: null }));

    await service.sendMessage(userAId, conversationPublicId, {
      type: MessageType.IMAGE,
      media_id: 'media_1234567890ABCDEF',
    });

    expect(mediaService.buildChatImagePayload).toHaveBeenCalledWith(
      userAId,
      conversationPublicId,
      'media_1234567890ABCDEF',
    );
    expect(chatRepository.createMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.IMAGE,
        mediaAssetId: '6e384cb5-8018-446d-9baa-1c2031d714b2',
      }),
    );
    const imageMessageInput = jest.mocked(chatRepository.createMessage).mock.calls[0]?.[0];
    expect(imageMessageInput?.payloadJson).toMatchObject({ media_id: 'media_1234567890ABCDEF' });
  });

  it('rejects HTML, client-forged SYSTEM messages, and blocked direct sends', async () => {
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(conversation());
    await expect(
      service.sendMessage(userAId, conversationPublicId, {
        type: MessageType.TEXT,
        content: '<b>不安全</b>',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.sendMessage(userAId, conversationPublicId, { type: MessageType.SYSTEM }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    jest.mocked(friendsService.isBlocked).mockResolvedValue(true);
    await expect(
      service.sendMessage(userAId, conversationPublicId, {
        type: MessageType.TEXT,
        content: '被拉黑后不能发送',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('builds a TASK_CARD snapshot on the server rather than accepting client payload', async () => {
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(conversation());
    jest.mocked(taskRepository.findPublishedByTaskId).mockResolvedValue({
      taskId: 'task_1234567890ABCDEF12345',
      title: '湖北省博物馆探索',
      subtitle: '编钟展厅',
      cover: 'task/covers/hubei.jpg',
      status: 'PUBLISHED',
    } as never);
    jest.mocked(chatRepository.createMessage).mockResolvedValue(
      message({
        type: MessageType.TASK_CARD,
        textContent: null,
        payloadJson: { target_type: 'TASK' },
      }),
    );

    await service.sendMessage(userAId, conversationPublicId, {
      type: MessageType.TASK_CARD,
      target_id: 'task_1234567890ABCDEF12345',
    });

    const taskCardInput = jest.mocked(chatRepository.createMessage).mock.calls[0]?.[0];
    expect(taskCardInput?.payloadJson).toMatchObject({
      target_type: 'TASK',
      title: '湖北省博物馆探索',
    });
  });

  it('requires Record access before creating a RECORD_CARD snapshot', async () => {
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(conversation());
    jest.mocked(recordsService.getRecord).mockRejectedValue(new ForbiddenException());

    await expect(
      service.sendMessage(userAId, conversationPublicId, {
        type: MessageType.RECORD_CARD,
        target_id: 'record_1234567890ABCDEF',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(recordRepository.findActiveByRecordId).not.toHaveBeenCalled();
  });

  it('requires a cursor and read target to belong to the current conversation', async () => {
    const foreignMessage = message({ conversationId: 'foreign-conversation-id' });
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(conversation());
    jest.mocked(chatRepository.findMessageByMessageId).mockResolvedValue(foreignMessage);

    await expect(
      service.listMessages(userAId, conversationPublicId, { cursor: foreignMessage.messageId }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.markRead(userAId, conversationPublicId, { message_id: foreignMessage.messageId }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('marks a conversation read and broadcasts the public reader identity', async () => {
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(conversation());
    jest.mocked(chatRepository.findMessageByMessageId).mockResolvedValue(message());
    jest.mocked(chatRepository.markRead).mockResolvedValue({ lastReadAt: new Date() } as never);
    jest.mocked(userRepository.findById).mockResolvedValue(activeUser(userAId, userAPublicId));

    await expect(
      service.markRead(userAId, conversationPublicId, {
        message_id: 'message_1234567890ABCDEF12345',
      }),
    ).resolves.toMatchObject({ conversation_id: conversationPublicId });
    expect(realtimeEvents.publish).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'conversation:read', user_id: userAPublicId }),
    );
  });

  it('allows only the sender to recall an unexpired ordinary message', async () => {
    jest
      .mocked(chatRepository.findMessageByMessageId)
      .mockResolvedValue(message({ senderUserId: userBId }));
    await expect(
      service.recallMessage(userAId, 'message_1234567890ABCDEF12345'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    jest
      .mocked(chatRepository.findMessageByMessageId)
      .mockResolvedValue(message({ createdAt: new Date(Date.now() - 3 * 60 * 1000) }));
    await expect(
      service.recallMessage(userAId, 'message_1234567890ABCDEF12345'),
    ).rejects.toBeInstanceOf(ConflictException);

    jest.mocked(chatRepository.findMessageByMessageId).mockResolvedValue(message());
    jest
      .mocked(chatRepository.recallMessage)
      .mockResolvedValue(message({ status: MessageStatus.RECALLED }));
    await expect(
      service.recallMessage(userAId, 'message_1234567890ABCDEF12345'),
    ).resolves.toMatchObject({
      status: MessageStatus.RECALLED,
      text_content: null,
    });
  });

  it('hides a message only for the requesting member', async () => {
    jest.mocked(chatRepository.findMessageByMessageId).mockResolvedValue(message());
    await expect(service.hideMessage(userAId, 'message_1234567890ABCDEF12345')).resolves.toEqual({
      hidden: true,
    });
    expect(chatRepository.hideMessage).toHaveBeenCalledWith(
      '5e384cb5-8018-446d-9baa-1c2031d714b2',
      userAId,
    );
  });

  it('creates a family conversation, syncs joined members, and never exposes internal user ids', async () => {
    const familyConversation = conversation({
      type: ConversationType.FAMILY,
      familyId: '6e384cb5-8018-446d-9baa-1c2031d714b2',
      directUserId: null,
      directPeerUserId: null,
    });
    jest.mocked(chatRepository.findActiveFamilyConversation).mockResolvedValue(null);
    jest.mocked(chatRepository.findActiveFamilyWithMembers).mockResolvedValue({
      id: '6e384cb5-8018-446d-9baa-1c2031d714b2',
      members: [{ userId: userAId, role: FamilyRole.OWNER }],
    } as never);
    jest.mocked(chatRepository.createFamily).mockResolvedValue(familyConversation);
    jest.mocked(chatRepository.createMessage).mockResolvedValue(
      message({
        type: MessageType.SYSTEM,
        senderUserId: null,
        payloadJson: { event: 'FAMILY_MEMBER_JOINED' },
      }),
    );
    jest.mocked(userRepository.findById).mockResolvedValue(activeUser(userBId, userBPublicId));

    await service.publishFamilyMemberJoined(
      '6e384cb5-8018-446d-9baa-1c2031d714b2',
      userBId,
      FamilyRole.MEMBER,
    );

    expect(chatRepository.upsertFamilyMember).toHaveBeenCalledWith(
      familyConversation.id,
      userBId,
      FamilyRole.MEMBER,
    );
    const systemMessageInput = jest.mocked(chatRepository.createMessage).mock.calls[0]?.[0];
    expect(systemMessageInput?.payloadJson).toMatchObject({ user_id: userBPublicId });
  });

  it('isolates best-effort family Trip notifications from chat write failures', async () => {
    jest.mocked(chatRepository.findActiveFamilyConversation).mockResolvedValue(null);
    jest
      .mocked(chatRepository.findActiveFamilyWithMembers)
      .mockRejectedValue(new Error('chat database unavailable'));

    await expect(
      service.notifyFamilyTripEventBestEffort(
        '6e384cb5-8018-446d-9baa-1c2031d714b2',
        'TRIP_STARTED',
        {
          trip_task_id: 'trip_1234567890ABCDEF12345',
        },
      ),
    ).resolves.toBeUndefined();
  });

  it('rejects a missing conversation before any message action', async () => {
    jest.mocked(chatRepository.findConversationByConversationId).mockResolvedValue(null);
    await expect(
      service.sendMessage(userAId, conversationPublicId, {
        type: MessageType.TEXT,
        content: '不存在会话',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
