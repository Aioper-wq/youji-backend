import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { FavoriteTargetType } from '@prisma/client';

import type { CommunityService } from '../src/community/community.service';
import { FavoritesService } from '../src/favorites/favorites.service';
import type { FavoriteRepository } from '../src/favorites/repositories/favorite.repository';
import type { PlaceRepository } from '../src/places/repositories/place.repository';
import type { SeriesRepository } from '../src/series/repositories/series.repository';
import type { TaskRepository } from '../src/tasks/repositories/task.repository';

const userId = '0e384cb5-8018-446d-9baa-1c2031d714b2';

describe('FavoritesService', () => {
  const favoriteRepository = {
    upsert: jest.fn(),
    delete: jest.fn(),
    list: jest.fn(),
  } as unknown as FavoriteRepository;
  const communityService = {
    assertCanAccessPost: jest.fn(),
    getPost: jest.fn(),
  } as unknown as CommunityService;
  const taskRepository = { findPublishedByTaskId: jest.fn() } as unknown as TaskRepository;
  const placeRepository = { findPublishedByPlaceId: jest.fn() } as unknown as PlaceRepository;
  const seriesRepository = { findPublishedBySeriesId: jest.fn() } as unknown as SeriesRepository;
  let service: FavoritesService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new FavoritesService(
      favoriteRepository,
      communityService,
      taskRepository,
      placeRepository,
      seriesRepository,
    );
  });

  it('checks post visibility before persisting an idempotent favorite', async () => {
    jest
      .mocked(communityService.getPost)
      .mockResolvedValue({ post_id: 'post_1234567890ABCDEF' } as never);
    jest.mocked(favoriteRepository.upsert).mockResolvedValue({
      favoriteId: 'favorite_1234567890ABC',
      targetType: FavoriteTargetType.POST,
      targetId: 'post_1234567890ABCDEF',
      createdAt: new Date('2026-08-17T00:00:00.000Z'),
    });

    await expect(
      service.createFavorite(userId, {
        target_type: FavoriteTargetType.POST,
        target_id: 'post_1234567890ABCDEF',
      }),
    ).resolves.toMatchObject({ target_type: FavoriteTargetType.POST });
    expect(communityService.assertCanAccessPost).toHaveBeenCalledWith(
      userId,
      'post_1234567890ABCDEF',
    );
    expect(favoriteRepository.upsert).toHaveBeenCalledWith(
      userId,
      FavoriteTargetType.POST,
      'post_1234567890ABCDEF',
      expect.stringMatching(/^favorite_/),
      { post: { connect: { postId: 'post_1234567890ABCDEF' } } },
    );
  });

  it('requires a real published non-community target', async () => {
    jest.mocked(taskRepository.findPublishedByTaskId).mockResolvedValue(null);
    await expect(
      service.createFavorite(userId, {
        target_type: FavoriteTargetType.TASK,
        target_id: 'task_1234567890ABCDEF',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('hides a previously favorited post that is no longer visible', async () => {
    jest.mocked(favoriteRepository.list).mockResolvedValue([
      {
        favoriteId: 'favorite_1234567890ABC',
        targetType: FavoriteTargetType.POST,
        targetId: 'post_1234567890ABCDEF',
        createdAt: new Date('2026-08-17T00:00:00.000Z'),
      },
    ]);
    jest.mocked(communityService.assertCanAccessPost).mockRejectedValue(new ForbiddenException());
    await expect(service.listFavorites(userId)).resolves.toEqual([]);
  });

  it('cancels a favorite idempotently', async () => {
    jest.mocked(favoriteRepository.delete).mockResolvedValue({ count: 0 });
    await expect(
      service.deleteFavorite(userId, {
        target_type: FavoriteTargetType.PLACE,
        target_id: 'place_1234567890ABCDEF',
      }),
    ).resolves.toEqual({ removed: false });
  });
});
