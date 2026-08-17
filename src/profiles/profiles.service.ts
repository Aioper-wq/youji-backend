import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import { CommunityRepository } from '../community/repositories/community.repository';
import { CommunityService, type CommunityPostPageResponse } from '../community/community.service';
import { ListCommunityPostsQueryDto } from '../community/dto/list-community-posts-query.dto';
import { FriendsService, type RelationshipStatus } from '../friends/friends.service';
import { ProfileRepository, type PublicProfile } from './repositories/profile.repository';

export interface PublicProfileResponse {
  user_id: string;
  avatar: string | null;
  nickname: string;
  signature: string | null;
  relationship_status: RelationshipStatus;
  public_post_count: number;
  visible_post_count: number;
  achievement_count: number;
}

@Injectable()
export class ProfilesService {
  constructor(
    private readonly profileRepository: ProfileRepository,
    private readonly communityRepository: CommunityRepository,
    private readonly communityService: CommunityService,
    private readonly friendsService: FriendsService,
  ) {}

  async getProfile(viewerUserId: string, publicUserId: string): Promise<PublicProfileResponse> {
    const profile = await this.requireVisibleProfile(viewerUserId, publicUserId);
    const [relationshipStatus, publicPostCount, visiblePostCount, achievementCount] =
      await Promise.all([
        this.friendsService.getRelationshipStatus(viewerUserId, profile.id),
        this.communityRepository.countPublicForAuthor(profile.id),
        this.communityRepository.countVisibleForAuthor(viewerUserId, profile.id),
        this.profileRepository.countBadges(profile.id),
      ]);
    return {
      user_id: profile.userId,
      avatar: profile.avatar,
      nickname: profile.nickname,
      signature: profile.signature,
      relationship_status: relationshipStatus,
      public_post_count: publicPostCount,
      visible_post_count: visiblePostCount,
      achievement_count: achievementCount,
    };
  }

  async listProfilePosts(
    viewerUserId: string,
    publicUserId: string,
    query: ListCommunityPostsQueryDto,
  ): Promise<CommunityPostPageResponse> {
    const profile = await this.requireVisibleProfile(viewerUserId, publicUserId);
    return this.communityService.listUserPosts(viewerUserId, profile.id, query);
  }

  private async requireVisibleProfile(
    viewerUserId: string,
    publicUserId: string,
  ): Promise<PublicProfile> {
    const profile = await this.profileRepository.findActiveByUserId(publicUserId);
    if (!profile) {
      throw new NotFoundException('用户不存在或不可用');
    }
    if (await this.friendsService.isBlocked(viewerUserId, profile.id)) {
      throw new ForbiddenException('双方存在拉黑关系，无法查看主页');
    }
    return profile;
  }
}
