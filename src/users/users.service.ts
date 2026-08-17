import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '@prisma/client';

import { MediaService } from '../media/media.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserRepository } from './repositories/user.repository';

export interface UserProfileResponse {
  user_id: string;
  phone: string | null;
  email: string | null;
  avatar: string | null;
  avatar_media_id: string | null;
  avatar_url_expires_at: Date | null;
  nickname: string;
  signature: string | null;
  current_family_id: string | null;
  created_at: Date;
  updated_at: Date;
  last_login_at: Date | null;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly mediaService: MediaService,
  ) {}

  async getCurrentUser(userId: string): Promise<UserProfileResponse> {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundException('用户不存在');
    }

    return this.toProfileResponse(user);
  }

  async updateCurrentUser(userId: string, dto: UpdateProfileDto): Promise<UserProfileResponse> {
    const currentUser = await this.userRepository.findById(userId);
    if (!currentUser) {
      throw new NotFoundException('用户不存在');
    }

    const avatarMediaAssetId = dto.avatar_media_id
      ? await this.mediaService.assertAvatarMedia(userId, dto.avatar_media_id)
      : undefined;
    const data = {
      ...(avatarMediaAssetId
        ? { avatar: null, avatarMediaAsset: { connect: { id: avatarMediaAssetId } } }
        : {}),
      ...(dto.nickname !== undefined ? { nickname: dto.nickname } : {}),
      ...(dto.signature !== undefined ? { signature: dto.signature || null } : {}),
    };

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }

    if (dto.nickname !== undefined && dto.nickname.length === 0) {
      throw new BadRequestException('昵称不能为空');
    }

    const user = await this.userRepository.updateProfile(userId, data);
    return this.toProfileResponse(user);
  }

  async toProfileResponse(user: User): Promise<UserProfileResponse> {
    const avatar = user.avatarMediaAssetId
      ? await this.mediaService.getAvatarReadAccess(user.id, user.avatarMediaAssetId)
      : null;
    return {
      user_id: user.userId,
      phone: user.phone,
      email: user.email,
      avatar: avatar?.signed_url ?? null,
      avatar_media_id: avatar?.media_id ?? null,
      avatar_url_expires_at: avatar?.expires_at ?? null,
      nickname: user.nickname,
      signature: user.signature,
      current_family_id: user.currentFamilyId,
      created_at: user.createdAt,
      updated_at: user.updatedAt,
      last_login_at: user.lastLoginAt,
    };
  }
}
