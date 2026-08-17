import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { FavoriteTargetType, type Prisma } from '@prisma/client';

import { CommunityService } from '../community/community.service';
import { generatePublicId } from '../common/utils/public-id.util';
import { PlaceRepository } from '../places/repositories/place.repository';
import { SeriesRepository } from '../series/repositories/series.repository';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { CreateFavoriteDto } from './dto/create-favorite.dto';
import { FavoriteRepository, type FavoriteDetail } from './repositories/favorite.repository';

export interface FavoriteResponse {
  favorite_id: string;
  target_type: FavoriteTargetType;
  target_id: string;
  created_at: Date;
}

@Injectable()
export class FavoritesService {
  constructor(
    private readonly favoriteRepository: FavoriteRepository,
    private readonly communityService: CommunityService,
    private readonly taskRepository: TaskRepository,
    private readonly placeRepository: PlaceRepository,
    private readonly seriesRepository: SeriesRepository,
  ) {}

  async createFavorite(userId: string, dto: CreateFavoriteDto): Promise<FavoriteResponse> {
    const target = await this.resolveTarget(userId, dto.target_type, dto.target_id);
    const favorite = await this.favoriteRepository.upsert(
      userId,
      dto.target_type,
      dto.target_id,
      generatePublicId('favorite'),
      target,
    );
    return this.toResponse(favorite);
  }

  async deleteFavorite(userId: string, dto: CreateFavoriteDto): Promise<{ removed: boolean }> {
    const result = await this.favoriteRepository.delete(userId, dto.target_type, dto.target_id);
    return { removed: result.count > 0 };
  }

  async listFavorites(userId: string): Promise<FavoriteResponse[]> {
    const favorites = await this.favoriteRepository.list(userId);
    const visible = await Promise.all(
      favorites.map(async (favorite) => {
        if (favorite.targetType !== FavoriteTargetType.POST) {
          return favorite;
        }
        try {
          await this.communityService.assertCanAccessPost(userId, favorite.targetId);
          return favorite;
        } catch (error) {
          if (error instanceof ForbiddenException || error instanceof NotFoundException) {
            return null;
          }
          throw error;
        }
      }),
    );
    return visible
      .filter((favorite): favorite is FavoriteDetail => Boolean(favorite))
      .map((favorite) => this.toResponse(favorite));
  }

  private async resolveTarget(
    userId: string,
    targetType: FavoriteTargetType,
    targetId: string,
  ): Promise<Pick<Prisma.FavoriteCreateInput, 'post' | 'task' | 'place' | 'series'>> {
    switch (targetType) {
      case FavoriteTargetType.POST: {
        await this.communityService.assertCanAccessPost(userId, targetId);
        const post = await this.communityService.getPost(userId, targetId);
        return { post: { connect: { postId: post.post_id } } };
      }
      case FavoriteTargetType.TASK: {
        const task = await this.taskRepository.findPublishedByTaskId(targetId);
        if (!task) throw new NotFoundException('可收藏的探索任务不存在或未发布');
        return { task: { connect: { id: task.id } } };
      }
      case FavoriteTargetType.PLACE: {
        const place = await this.placeRepository.findPublishedByPlaceId(targetId);
        if (!place) throw new NotFoundException('可收藏的地点不存在或未发布');
        return { place: { connect: { id: place.id } } };
      }
      case FavoriteTargetType.SERIES: {
        const series = await this.seriesRepository.findPublishedBySeriesId(targetId);
        if (!series) throw new NotFoundException('可收藏的探索系列不存在或未发布');
        return { series: { connect: { id: series.id } } };
      }
    }
  }

  private toResponse(favorite: FavoriteDetail): FavoriteResponse {
    return {
      favorite_id: favorite.favoriteId,
      target_type: favorite.targetType,
      target_id: favorite.targetId,
      created_at: favorite.createdAt,
    };
  }
}
