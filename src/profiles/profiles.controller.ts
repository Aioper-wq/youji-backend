import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { ListCommunityPostsQueryDto } from '../community/dto/list-community-posts-query.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { type CommunityPostPageResponse } from '../community/community.service';
import { ProfilesService, type PublicProfileResponse } from './profiles.service';

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Profile 个人主页')
@Controller('users')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get(':userId/profile')
  @ApiOperation({ summary: '查询不含账户、家庭和私有 Record 的公开个人主页' })
  @ApiParam({ name: 'userId', example: 'YJ23AEF190B21991E1C', description: '用户公开 user_id' })
  getProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') publicUserId: string,
  ): Promise<PublicProfileResponse> {
    return this.profilesService.getProfile(user.id, publicUserId);
  }

  @Get(':userId/posts')
  @ApiOperation({ summary: '按服务端关系与可见性规则查询个人主页社区动态' })
  @ApiParam({ name: 'userId', example: 'YJ23AEF190B21991E1C', description: '用户公开 user_id' })
  listPosts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') publicUserId: string,
    @Query() query: ListCommunityPostsQueryDto,
  ): Promise<CommunityPostPageResponse> {
    return this.profilesService.listProfilePosts(user.id, publicUserId, query);
  }
}
