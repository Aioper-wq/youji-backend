import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { FriendRequestStatus, UserRole, UserStatus, type User } from '@prisma/client';

import { FriendsService } from '../src/friends/friends.service';
import type { FriendRepository } from '../src/friends/repositories/friend.repository';
import type { UserRepository } from '../src/users/repositories/user.repository';

const senderId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const receiverId = '1e384cb5-8018-446d-9baa-1c2031d714b2';

const user = (id: string, userId: string): User => ({
  id,
  userId,
  phone: null,
  email: null,
  passwordHash: '$argon2id$test',
  avatar: null,
  avatarMediaAssetId: null,
  nickname: userId,
  signature: null,
  status: UserStatus.ACTIVE,
  role: UserRole.USER,
  currentFamilyId: null,
  createdAt: new Date('2026-08-17T00:00:00.000Z'),
  updatedAt: new Date('2026-08-17T00:00:00.000Z'),
  lastLoginAt: null,
  deletedAt: null,
});

const request = (status: FriendRequestStatus = FriendRequestStatus.PENDING) =>
  ({
    id: 'b9b90b47-151c-45fa-9988-2b41cac051de',
    requestId: 'friendreq_1234567890ABC',
    senderUserId: senderId,
    receiverUserId: receiverId,
    status,
    createdAt: new Date('2026-08-17T00:00:00.000Z'),
    updatedAt: new Date('2026-08-17T00:00:00.000Z'),
    sender: { id: senderId, userId: 'YJSENDER', avatar: null, nickname: '发送者' },
    receiver: { id: receiverId, userId: 'YJRECEIVER', avatar: null, nickname: '接收者' },
  }) as never;

describe('FriendsService', () => {
  const friendRepository = {
    findBlockBetween: jest.fn(),
    findFriend: jest.fn(),
    findDirectedRequest: jest.fn(),
    createRequest: jest.fn(),
    updateRequest: jest.fn(),
    findRequestByRequestId: jest.fn(),
    acceptRequest: jest.fn(),
    removeFriend: jest.fn(),
    blockUser: jest.fn(),
    unblockUser: jest.fn(),
    listFriends: jest.fn(),
    listRequests: jest.fn(),
  } as unknown as FriendRepository;
  const userRepository = { findActiveByUserId: jest.fn() } as unknown as UserRepository;
  let service: FriendsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new FriendsService(friendRepository, userRepository);
    jest.mocked(friendRepository.findBlockBetween).mockResolvedValue(null);
    jest.mocked(friendRepository.findFriend).mockResolvedValue(null);
  });

  it('rejects friend requests to oneself', async () => {
    jest.mocked(userRepository.findActiveByUserId).mockResolvedValue(user(senderId, 'YJSENDER'));
    await expect(service.sendRequest(senderId, { user_id: 'YJSENDER' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects a request when either user has blocked the other', async () => {
    jest
      .mocked(userRepository.findActiveByUserId)
      .mockResolvedValue(user(receiverId, 'YJRECEIVER'));
    jest.mocked(friendRepository.findBlockBetween).mockResolvedValue({ id: 'block-id' } as never);
    await expect(service.sendRequest(senderId, { user_id: 'YJRECEIVER' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('creates one pending request when no relationship exists', async () => {
    jest
      .mocked(userRepository.findActiveByUserId)
      .mockResolvedValue(user(receiverId, 'YJRECEIVER'));
    jest.mocked(friendRepository.findDirectedRequest).mockResolvedValue(null);
    jest.mocked(friendRepository.createRequest).mockResolvedValue(request());

    await expect(service.sendRequest(senderId, { user_id: 'YJRECEIVER' })).resolves.toMatchObject({
      status: FriendRequestStatus.PENDING,
      direction: 'SENT',
    });
    expect(friendRepository.createRequest).toHaveBeenCalledWith(
      expect.stringMatching(/^friendreq_/),
      senderId,
      receiverId,
    );
  });

  it('rejects duplicate pending requests in either direction', async () => {
    jest
      .mocked(userRepository.findActiveByUserId)
      .mockResolvedValue(user(receiverId, 'YJRECEIVER'));
    jest
      .mocked(friendRepository.findDirectedRequest)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(request());
    await expect(service.sendRequest(senderId, { user_id: 'YJRECEIVER' })).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('only lets the receiver accept a pending request', async () => {
    jest.mocked(friendRepository.findRequestByRequestId).mockResolvedValue(request());
    jest
      .mocked(friendRepository.acceptRequest)
      .mockResolvedValue(request(FriendRequestStatus.ACCEPTED));

    await expect(
      service.acceptRequest(receiverId, 'friendreq_1234567890ABC'),
    ).resolves.toMatchObject({
      status: FriendRequestStatus.ACCEPTED,
      direction: 'RECEIVED',
    });
    await expect(service.acceptRequest(senderId, 'friendreq_1234567890ABC')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('returns idempotent removal and delegates block cleanup to the repository transaction', async () => {
    jest
      .mocked(userRepository.findActiveByUserId)
      .mockResolvedValue(user(receiverId, 'YJRECEIVER'));
    jest.mocked(friendRepository.removeFriend).mockResolvedValue({ count: 0 });
    jest.mocked(friendRepository.blockUser).mockResolvedValue({ id: 'block-id' } as never);

    await expect(service.removeFriend(senderId, 'YJRECEIVER')).resolves.toEqual({ removed: false });
    await expect(service.block(senderId, 'YJRECEIVER')).resolves.toEqual({ blocked: true });
    expect(friendRepository.blockUser).toHaveBeenCalledWith(senderId, receiverId);
  });
});
