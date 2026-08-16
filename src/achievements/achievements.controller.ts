import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  AchievementsService,
  type BadgeResponse,
  type UserBadgeResponse,
} from './achievements.service';
import { ListMyBadgesQueryDto } from './dto/list-my-badges-query.dto';

@ApiTags('Badge 徽章')
@Controller('badges')
export class AchievementsController {
  constructor(private readonly achievementsService: AchievementsService) {}

  @Get()
  @ApiOperation({ summary: '浏览当前启用的官方徽章定义与规则' })
  listBadges(): Promise<BadgeResponse[]> {
    return this.achievementsService.listBadges();
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '查询当前用户已获得的私有徽章' })
  listMyBadges(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListMyBadgesQueryDto,
  ): Promise<UserBadgeResponse[]> {
    return this.achievementsService.listMyBadges(user.id, query);
  }
}
