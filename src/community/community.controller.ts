import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  CommunityService,
  type CommunityCommentResponse,
  type CommunityPostPageResponse,
  type CommunityPostResponse,
} from './community.service';
import { CreateCommunityCommentDto } from './dto/create-community-comment.dto';
import { CreateCommunityPostDto } from './dto/create-community-post.dto';
import { ListCommunityPostsQueryDto } from './dto/list-community-posts-query.dto';
import { UpdateCommunityPostDto } from './dto/update-community-post.dto';

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Community 社区')
@Controller('community')
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Post('posts')
  @ApiOperation({ summary: '发布社区副本；不会修改私有 Record、Ticket 或 Badge 源数据' })
  createPost(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateCommunityPostDto,
  ): Promise<CommunityPostResponse> {
    return this.communityService.createPost(user.id, dto);
  }

  @Get('posts')
  @ApiOperation({ summary: '按服务端可见性返回社区时间流' })
  listPosts(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListCommunityPostsQueryDto,
  ): Promise<CommunityPostPageResponse> {
    return this.communityService.listPosts(user.id, query);
  }

  @Get('posts/:id')
  @ApiOperation({ summary: '查询服务端授权后的社区帖子详情' })
  @ApiParam({ name: 'id', example: 'post_A1B2C3D4E5F6', description: '社区公开 post_id' })
  getPost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
  ): Promise<CommunityPostResponse> {
    return this.communityService.getPost(user.id, postId);
  }

  @Patch('posts/:id')
  @ApiOperation({ summary: '作者修改社区正文或可见性；不修改来源数据' })
  @ApiParam({ name: 'id', example: 'post_A1B2C3D4E5F6', description: '社区公开 post_id' })
  updatePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
    @Body() dto: UpdateCommunityPostDto,
  ): Promise<CommunityPostResponse> {
    return this.communityService.updatePost(user.id, postId, dto);
  }

  @Delete('posts/:id')
  @ApiOperation({ summary: '作者软删除社区帖子及其社区媒体，不影响来源数据' })
  @ApiParam({ name: 'id', example: 'post_A1B2C3D4E5F6', description: '社区公开 post_id' })
  deletePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
  ): Promise<{ deleted: true }> {
    return this.communityService.deletePost(user.id, postId);
  }

  @Post('posts/:id/like')
  @ApiOperation({ summary: '点赞；重复请求幂等' })
  @ApiParam({ name: 'id', example: 'post_A1B2C3D4E5F6', description: '社区公开 post_id' })
  likePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
  ): Promise<{ liked: boolean }> {
    return this.communityService.likePost(user.id, postId);
  }

  @Delete('posts/:id/like')
  @ApiOperation({ summary: '取消点赞；重复请求幂等' })
  @ApiParam({ name: 'id', example: 'post_A1B2C3D4E5F6', description: '社区公开 post_id' })
  unlikePost(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
  ): Promise<{ unliked: boolean }> {
    return this.communityService.unlikePost(user.id, postId);
  }

  @Post('posts/:id/comments')
  @ApiOperation({ summary: '创建一级评论或回复一级评论' })
  @ApiParam({ name: 'id', example: 'post_A1B2C3D4E5F6', description: '社区公开 post_id' })
  createComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
    @Body() dto: CreateCommunityCommentDto,
  ): Promise<CommunityCommentResponse> {
    return this.communityService.createComment(user.id, postId, dto);
  }

  @Get('posts/:id/comments')
  @ApiOperation({ summary: '查询服务端授权后的帖子评论' })
  @ApiParam({ name: 'id', example: 'post_A1B2C3D4E5F6', description: '社区公开 post_id' })
  listComments(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') postId: string,
  ): Promise<CommunityCommentResponse[]> {
    return this.communityService.listComments(user.id, postId);
  }

  @Delete('comments/:id')
  @ApiOperation({ summary: '评论作者或帖子作者软删除评论' })
  @ApiParam({ name: 'id', example: 'comment_A1B2C3D4E5F6', description: '评论公开 comment_id' })
  deleteComment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') commentId: string,
  ): Promise<{ deleted: true }> {
    return this.communityService.deleteComment(user.id, commentId);
  }
}
