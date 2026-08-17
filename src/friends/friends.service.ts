import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FriendRequestStatus } from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { UserRepository } from '../users/repositories/user.repository';
import { SendFriendRequestDto } from './dto/send-friend-request.dto';
import {
  FriendRepository,
  type FriendDetail,
  type FriendRequestDetail,
} from './repositories/friend.repository';

export type RelationshipStatus = 'SELF' | 'FRIEND' | 'PENDING' | 'NONE' | 'BLOCKED';

export interface FriendRequestResponse {
  request_id: string;
  status: FriendRequestStatus;
  direction: 'SENT' | 'RECEIVED';
  sender: { user_id: string; avatar: string | null; nickname: string };
  receiver: { user_id: string; avatar: string | null; nickname: string };
  created_at: Date;
  updated_at: Date;
}

export interface FriendResponse {
  user_id: string;
  avatar: string | null;
  nickname: string;
  created_at: Date;
}

@Injectable()
export class FriendsService {
  constructor(
    private readonly friendRepository: FriendRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async sendRequest(userId: string, dto: SendFriendRequestDto): Promise<FriendRequestResponse> {
    const receiver = await this.requireActiveUser(dto.user_id);
    if (receiver.id === userId) {
      throw new BadRequestException('不能向自己发送好友申请');
    }
    await this.assertNotBlocked(userId, receiver.id);
    if (await this.friendRepository.findFriend(userId, receiver.id)) {
      throw new ConflictException('对方已经是你的好友');
    }

    const [direct, reverse] = await Promise.all([
      this.friendRepository.findDirectedRequest(userId, receiver.id),
      this.friendRepository.findDirectedRequest(receiver.id, userId),
    ]);
    if (
      direct?.status === FriendRequestStatus.PENDING ||
      reverse?.status === FriendRequestStatus.PENDING
    ) {
      throw new ConflictException('已存在有效好友申请');
    }
    if (
      direct?.status === FriendRequestStatus.ACCEPTED ||
      reverse?.status === FriendRequestStatus.ACCEPTED
    ) {
      throw new ConflictException('好友关系状态异常，请刷新后重试');
    }

    const request = direct
      ? await this.friendRepository.updateRequest(direct.id, FriendRequestStatus.PENDING)
      : await this.friendRepository.createRequest(
          generatePublicId('friendreq'),
          userId,
          receiver.id,
        );
    return this.toRequestResponse(request, userId);
  }

  async listRequests(userId: string): Promise<FriendRequestResponse[]> {
    const requests = await this.friendRepository.listRequests(userId);
    return requests.map((request) => this.toRequestResponse(request, userId));
  }

  async acceptRequest(userId: string, requestId: string): Promise<FriendRequestResponse> {
    const request = await this.requireRequestReceiver(userId, requestId);
    await this.assertNotBlocked(userId, request.senderUserId);
    if (request.status !== FriendRequestStatus.PENDING) {
      throw new ConflictException('该好友申请当前不能接受');
    }
    return this.toRequestResponse(await this.friendRepository.acceptRequest(request), userId);
  }

  async rejectRequest(userId: string, requestId: string): Promise<FriendRequestResponse> {
    const request = await this.requireRequestReceiver(userId, requestId);
    if (request.status !== FriendRequestStatus.PENDING) {
      throw new ConflictException('该好友申请当前不能拒绝');
    }
    return this.toRequestResponse(
      await this.friendRepository.updateRequest(request.id, FriendRequestStatus.REJECTED),
      userId,
    );
  }

  async listFriends(userId: string): Promise<FriendResponse[]> {
    const friends = await this.friendRepository.listFriends(userId);
    return friends.map((friend) => this.toFriendResponse(friend, userId));
  }

  async removeFriend(userId: string, friendPublicUserId: string): Promise<{ removed: boolean }> {
    const otherUser = await this.requireActiveUser(friendPublicUserId);
    const result = await this.friendRepository.removeFriend(userId, otherUser.id);
    return { removed: result.count > 0 };
  }

  async block(userId: string, blockedPublicUserId: string): Promise<{ blocked: true }> {
    const otherUser = await this.requireActiveUser(blockedPublicUserId);
    if (otherUser.id === userId) {
      throw new BadRequestException('不能拉黑自己');
    }
    await this.friendRepository.blockUser(userId, otherUser.id);
    return { blocked: true };
  }

  async unblock(userId: string, blockedPublicUserId: string): Promise<{ unblocked: boolean }> {
    const otherUser = await this.requireActiveUser(blockedPublicUserId);
    const result = await this.friendRepository.unblockUser(userId, otherUser.id);
    return { unblocked: result.count > 0 };
  }

  async isFriend(userId: string, otherUserId: string): Promise<boolean> {
    if (userId === otherUserId) {
      return false;
    }
    return Boolean(await this.friendRepository.findFriend(userId, otherUserId));
  }

  async isBlocked(userId: string, otherUserId: string): Promise<boolean> {
    if (userId === otherUserId) {
      return false;
    }
    return Boolean(await this.friendRepository.findBlockBetween(userId, otherUserId));
  }

  async getRelationshipStatus(userId: string, otherUserId: string): Promise<RelationshipStatus> {
    if (userId === otherUserId) {
      return 'SELF';
    }
    if (await this.isBlocked(userId, otherUserId)) {
      return 'BLOCKED';
    }
    if (await this.isFriend(userId, otherUserId)) {
      return 'FRIEND';
    }
    const [direct, reverse] = await Promise.all([
      this.friendRepository.findDirectedRequest(userId, otherUserId),
      this.friendRepository.findDirectedRequest(otherUserId, userId),
    ]);
    return direct?.status === FriendRequestStatus.PENDING ||
      reverse?.status === FriendRequestStatus.PENDING
      ? 'PENDING'
      : 'NONE';
  }

  private async requireRequestReceiver(
    userId: string,
    requestId: string,
  ): Promise<FriendRequestDetail> {
    const request = await this.friendRepository.findRequestByRequestId(requestId);
    if (!request) {
      throw new NotFoundException('好友申请不存在');
    }
    if (request.receiverUserId !== userId) {
      throw new ForbiddenException('无权处理该好友申请');
    }
    return request;
  }

  private async requireActiveUser(publicUserId: string) {
    const user = await this.userRepository.findActiveByUserId(publicUserId);
    if (!user || user.status !== 'ACTIVE') {
      throw new NotFoundException('用户不存在或不可用');
    }
    return user;
  }

  private async assertNotBlocked(userId: string, otherUserId: string): Promise<void> {
    if (await this.isBlocked(userId, otherUserId)) {
      throw new ForbiddenException('双方存在拉黑关系，不能执行该操作');
    }
  }

  private toRequestResponse(request: FriendRequestDetail, userId: string): FriendRequestResponse {
    return {
      request_id: request.requestId,
      status: request.status,
      direction: request.senderUserId === userId ? 'SENT' : 'RECEIVED',
      sender: {
        user_id: request.sender.userId,
        avatar: request.sender.avatar,
        nickname: request.sender.nickname,
      },
      receiver: {
        user_id: request.receiver.userId,
        avatar: request.receiver.avatar,
        nickname: request.receiver.nickname,
      },
      created_at: request.createdAt,
      updated_at: request.updatedAt,
    };
  }

  private toFriendResponse(friend: FriendDetail, userId: string): FriendResponse {
    const otherUser = friend.userId === userId ? friend.friendUser : friend.user;
    return {
      user_id: otherUser.userId,
      avatar: otherUser.avatar,
      nickname: otherUser.nickname,
      created_at: friend.createdAt,
    };
  }
}
