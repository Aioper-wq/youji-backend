import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SendFriendRequestDto } from './dto/send-friend-request.dto';
import { FriendsService, type FriendRequestResponse, type FriendResponse } from './friends.service';

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Friend 好友关系')
@Controller('friends')
export class FriendsController {
  constructor(private readonly friendsService: FriendsService) {}

  @Post('requests')
  @ApiOperation({ summary: '发送好友申请' })
  sendRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SendFriendRequestDto,
  ): Promise<FriendRequestResponse> {
    return this.friendsService.sendRequest(user.id, dto);
  }

  @Get('requests')
  @ApiOperation({ summary: '查询我发送和收到的好友申请' })
  listRequests(@CurrentUser() user: AuthenticatedUser): Promise<FriendRequestResponse[]> {
    return this.friendsService.listRequests(user.id);
  }

  @Post('requests/:id/accept')
  @ApiOperation({ summary: '接受收到的好友申请' })
  @ApiParam({
    name: 'id',
    example: 'friendreq_A1B2C3D4E5F6',
    description: '好友申请公开 request_id',
  })
  acceptRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') requestId: string,
  ): Promise<FriendRequestResponse> {
    return this.friendsService.acceptRequest(user.id, requestId);
  }

  @Post('requests/:id/reject')
  @ApiOperation({ summary: '拒绝收到的好友申请' })
  @ApiParam({
    name: 'id',
    example: 'friendreq_A1B2C3D4E5F6',
    description: '好友申请公开 request_id',
  })
  rejectRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') requestId: string,
  ): Promise<FriendRequestResponse> {
    return this.friendsService.rejectRequest(user.id, requestId);
  }

  @Get()
  @ApiOperation({ summary: '查询当前用户好友列表' })
  listFriends(@CurrentUser() user: AuthenticatedUser): Promise<FriendResponse[]> {
    return this.friendsService.listFriends(user.id);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除好友关系，id 为好友公开 user_id' })
  @ApiParam({ name: 'id', example: 'YJ23AEF190B21991E1C', description: '好友公开 user_id' })
  removeFriend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') friendPublicUserId: string,
  ): Promise<{ removed: boolean }> {
    return this.friendsService.removeFriend(user.id, friendPublicUserId);
  }
}

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Block 拉黑')
@Controller('blocks')
export class BlocksController {
  constructor(private readonly friendsService: FriendsService) {}

  @Post(':userId')
  @ApiOperation({ summary: '拉黑用户，同时移除好友关系和待处理申请' })
  @ApiParam({ name: 'userId', example: 'YJ23AEF190B21991E1C', description: '目标公开 user_id' })
  block(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') blockedPublicUserId: string,
  ): Promise<{ blocked: true }> {
    return this.friendsService.block(user.id, blockedPublicUserId);
  }

  @Delete(':userId')
  @ApiOperation({ summary: '解除拉黑' })
  @ApiParam({ name: 'userId', example: 'YJ23AEF190B21991E1C', description: '目标公开 user_id' })
  unblock(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') blockedPublicUserId: string,
  ): Promise<{ unblocked: boolean }> {
    return this.friendsService.unblock(user.id, blockedPublicUserId);
  }
}
