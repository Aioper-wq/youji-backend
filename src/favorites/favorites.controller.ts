import { Body, Controller, Delete, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateFavoriteDto } from './dto/create-favorite.dto';
import { FavoritesService, type FavoriteResponse } from './favorites.service';

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Favorite 收藏')
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Post()
  @ApiOperation({ summary: '创建收藏；重复收藏幂等' })
  createFavorite(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFavoriteDto,
  ): Promise<FavoriteResponse> {
    return this.favoritesService.createFavorite(user.id, dto);
  }

  @Delete()
  @ApiOperation({ summary: '取消收藏；重复请求幂等' })
  deleteFavorite(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFavoriteDto,
  ): Promise<{ removed: boolean }> {
    return this.favoritesService.deleteFavorite(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: '查询当前用户可见的收藏' })
  listFavorites(@CurrentUser() user: AuthenticatedUser): Promise<FavoriteResponse[]> {
    return this.favoritesService.listFavorites(user.id);
  }
}
