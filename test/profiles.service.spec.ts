import { ForbiddenException, NotFoundException } from '@nestjs/common';

import type { CommunityRepository } from '../src/community/repositories/community.repository';
import type { CommunityService } from '../src/community/community.service';
import type { FriendsService } from '../src/friends/friends.service';
import { ProfilesService } from '../src/profiles/profiles.service';
import type { ProfileRepository } from '../src/profiles/repositories/profile.repository';

const viewerId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const profileId = '1e384cb5-8018-446d-9baa-1c2031d714b2';

describe('ProfilesService', () => {
  const profileRepository = {
    findActiveByUserId: jest.fn(),
    countBadges: jest.fn(),
  } as unknown as ProfileRepository;
  const communityRepository = {
    countPublicForAuthor: jest.fn(),
    countVisibleForAuthor: jest.fn(),
  } as unknown as CommunityRepository;
  const communityService = { listUserPosts: jest.fn() } as unknown as CommunityService;
  const friendsService = {
    isBlocked: jest.fn(),
    getRelationshipStatus: jest.fn(),
  } as unknown as FriendsService;
  let service: ProfilesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProfilesService(
      profileRepository,
      communityRepository,
      communityService,
      friendsService,
    );
    jest.mocked(profileRepository.findActiveByUserId).mockResolvedValue({
      id: profileId,
      userId: 'YJPROFILE',
      avatar: 'avatars/public.png',
      nickname: '公开用户',
      signature: '探索世界',
    } as never);
    jest.mocked(friendsService.isBlocked).mockResolvedValue(false);
  });

  it('returns only public profile fields and visibility-scoped community counts', async () => {
    jest.mocked(friendsService.getRelationshipStatus).mockResolvedValue('FRIEND');
    jest.mocked(communityRepository.countPublicForAuthor).mockResolvedValue(2);
    jest.mocked(communityRepository.countVisibleForAuthor).mockResolvedValue(5);
    jest.mocked(profileRepository.countBadges).mockResolvedValue(3);

    await expect(service.getProfile(viewerId, 'YJPROFILE')).resolves.toEqual({
      user_id: 'YJPROFILE',
      avatar: 'avatars/public.png',
      nickname: '公开用户',
      signature: '探索世界',
      relationship_status: 'FRIEND',
      public_post_count: 2,
      visible_post_count: 5,
      achievement_count: 3,
    });
  });

  it('rejects profile access when either side blocked the other', async () => {
    jest.mocked(friendsService.isBlocked).mockResolvedValue(true);
    await expect(service.getProfile(viewerId, 'YJPROFILE')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('does not expose nonexistent users', async () => {
    jest.mocked(profileRepository.findActiveByUserId).mockResolvedValue(null);
    await expect(service.getProfile(viewerId, 'YJMISSING')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('delegates profile dynamics to Community visibility filtering instead of Record access', async () => {
    jest.mocked(communityService.listUserPosts).mockResolvedValue({ items: [], next_cursor: null });
    await expect(service.listProfilePosts(viewerId, 'YJPROFILE', { limit: 20 })).resolves.toEqual({
      items: [],
      next_cursor: null,
    });
    expect(communityService.listUserPosts).toHaveBeenCalledWith(viewerId, profileId, { limit: 20 });
  });
});
