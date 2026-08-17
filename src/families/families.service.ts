import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { FamilyRole, type FamilyMember } from '@prisma/client';

import { ChatService } from '../chat/chat.service';
import { UserRepository } from '../users/repositories/user.repository';
import { AddFamilyMemberDto } from './dto/add-family-member.dto';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';
import { FamilyRepository, type FamilyDetail } from './repositories/family.repository';

export interface FamilyResponse {
  family_id: string;
  name: string;
  avatar: string | null;
  owner_user_id: string;
  created_at: Date;
  updated_at: Date;
  members: Array<{
    user_id: string;
    nickname: string;
    avatar: string | null;
    role: FamilyRole;
    joined_at: Date;
  }>;
}

@Injectable()
export class FamiliesService {
  private readonly logger = new Logger(FamiliesService.name);

  constructor(
    private readonly familyRepository: FamilyRepository,
    private readonly userRepository: UserRepository,
    @Inject(forwardRef(() => ChatService)) private readonly chatService: ChatService,
  ) {}

  async createFamily(userId: string, dto: CreateFamilyDto): Promise<FamilyResponse> {
    const family = await this.familyRepository.createWithOwner({
      ownerUserId: userId,
      name: dto.name,
      avatar: dto.avatar,
    });

    return this.toResponse(family);
  }

  async getCurrentFamily(userId: string): Promise<FamilyResponse> {
    const family = await this.familyRepository.findCurrentByUserId(userId);
    if (!family) {
      throw new NotFoundException('当前未加入家庭');
    }

    return this.toResponse(family);
  }

  async updateCurrentFamily(userId: string, dto: UpdateFamilyDto): Promise<FamilyResponse> {
    const family = await this.requireCurrentFamily(userId);
    await this.assertRole(family.id, userId, [FamilyRole.OWNER]);

    const data = {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.avatar !== undefined ? { avatar: dto.avatar || null } : {}),
    };
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }

    const updatedFamily = await this.familyRepository.updateFamily(family.id, data);
    return this.toResponse(updatedFamily);
  }

  async addMemberToCurrentFamily(userId: string, dto: AddFamilyMemberDto): Promise<FamilyResponse> {
    const family = await this.requireCurrentFamily(userId);
    const operator = await this.assertRole(family.id, userId, [FamilyRole.OWNER, FamilyRole.ADMIN]);

    if (dto.role === FamilyRole.OWNER) {
      throw new BadRequestException('家庭所有者不能通过成员接口添加');
    }

    if (operator.role === FamilyRole.ADMIN && dto.role === FamilyRole.ADMIN) {
      throw new ForbiddenException('管理员不能添加管理员');
    }

    const targetUser = await this.userRepository.findActiveByUserId(dto.user_id);
    if (!targetUser) {
      throw new NotFoundException('待添加用户不存在或不可用');
    }

    if (targetUser.id === userId) {
      throw new ConflictException('用户已在当前家庭中');
    }

    const existingMembership = await this.familyRepository.findActiveMembership(
      family.id,
      targetUser.id,
    );
    if (existingMembership) {
      throw new ConflictException('用户已在当前家庭中');
    }

    const addedFamily = await this.familyRepository.addMember({
      familyId: family.id,
      userId: targetUser.id,
      role: dto.role,
    });

    await this.notifyChatBestEffort(() =>
      this.chatService.publishFamilyMemberJoined(family.id, targetUser.id, dto.role),
    );

    return this.toResponse(addedFamily);
  }

  async removeMemberFromCurrentFamily(
    userId: string,
    targetPublicUserId: string,
  ): Promise<FamilyResponse> {
    const family = await this.requireCurrentFamily(userId);
    const operator = await this.assertRole(family.id, userId, [FamilyRole.OWNER, FamilyRole.ADMIN]);
    const targetUser = await this.userRepository.findActiveByUserId(targetPublicUserId);
    if (!targetUser) {
      throw new NotFoundException('待移除用户不存在或不可用');
    }
    const membership = await this.familyRepository.findActiveMembership(family.id, targetUser.id);
    if (!membership) {
      throw new NotFoundException('用户不属于当前家庭');
    }
    if (membership.role === FamilyRole.OWNER) {
      throw new ForbiddenException('不能通过成员接口移除家庭所有者');
    }
    if (operator.role === FamilyRole.ADMIN && membership.role === FamilyRole.ADMIN) {
      throw new ForbiddenException('管理员不能移除管理员');
    }

    const updatedFamily = await this.familyRepository.removeMember(family.id, targetUser.id);
    await this.notifyChatBestEffort(() =>
      this.chatService.publishFamilyMemberLeft(family.id, targetUser.id),
    );
    return this.toResponse(updatedFamily);
  }

  async assertActiveMembership(familyId: string, userId: string): Promise<FamilyMember> {
    const membership = await this.familyRepository.findActiveMembership(familyId, userId);
    if (!membership) {
      throw new ForbiddenException('无权访问该家庭');
    }

    return membership;
  }

  async assertRole(
    familyId: string,
    userId: string,
    allowedRoles: FamilyRole[],
  ): Promise<FamilyMember> {
    const membership = await this.assertActiveMembership(familyId, userId);
    if (!allowedRoles.includes(membership.role)) {
      throw new ForbiddenException('当前家庭角色无此权限');
    }

    return membership;
  }

  private async requireCurrentFamily(userId: string): Promise<FamilyDetail> {
    const family = await this.familyRepository.findCurrentByUserId(userId);
    if (!family) {
      throw new NotFoundException('当前未加入家庭');
    }

    return family;
  }

  private toResponse(family: FamilyDetail): FamilyResponse {
    return {
      family_id: family.id,
      name: family.name,
      avatar: family.avatar,
      owner_user_id: family.owner.userId,
      created_at: family.createdAt,
      updated_at: family.updatedAt,
      members: family.members.map((member) => ({
        user_id: member.user.userId,
        nickname: member.user.nickname,
        avatar: member.user.avatar,
        role: member.role,
        joined_at: member.joinedAt,
      })),
    };
  }

  private async notifyChatBestEffort(operation: () => Promise<void>): Promise<void> {
    try {
      await operation();
    } catch (error: unknown) {
      this.logger.warn(
        `家庭聊天同步失败：${error instanceof Error ? error.message : 'unknown error'}`,
      );
    }
  }
}
