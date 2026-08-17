import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  ChatService,
  type ConversationResponse,
  type MessagePageResponse,
  type MessageResponse,
} from './chat.service';
import { ListMessagesQueryDto } from './dto/list-messages-query.dto';
import { ReadConversationDto } from './dto/read-conversation.dto';
import { SendMessageDto } from './dto/send-message.dto';

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Chat 会话与消息')
@Controller('conversations')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Get()
  @ApiOperation({ summary: '查询当前用户可访问的会话列表及未读数' })
  listConversations(@CurrentUser() user: AuthenticatedUser): Promise<ConversationResponse[]> {
    return this.chatService.listConversations(user.id);
  }

  @Post('direct/:userId')
  @ApiOperation({ summary: '创建或获取已接受好友的私聊会话（幂等）' })
  @ApiParam({ name: 'userId', description: '目标用户公开 user_id', example: 'YJ23AEF190B21991E1C' })
  createDirectConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') targetPublicUserId: string,
  ): Promise<ConversationResponse> {
    return this.chatService.createDirectConversation(user.id, targetPublicUserId);
  }

  @Get(':id')
  @ApiOperation({ summary: '读取一个当前用户有成员权限的会话' })
  @ApiParam({ name: 'id', description: '会话公开 conversation_id' })
  getConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') conversationId: string,
  ): Promise<ConversationResponse> {
    return this.chatService.getConversation(user.id, conversationId);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: '按 created_at/id 倒序游标分页读取消息' })
  @ApiParam({ name: 'id', description: '会话公开 conversation_id' })
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') conversationId: string,
    @Query() query: ListMessagesQueryDto,
  ): Promise<MessagePageResponse> {
    return this.chatService.listMessages(user.id, conversationId, query);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: '发送文本、图片元数据或服务端生成快照的卡片消息' })
  @ApiParam({ name: 'id', description: '会话公开 conversation_id' })
  sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') conversationId: string,
    @Body() dto: SendMessageDto,
  ): Promise<MessageResponse> {
    return this.chatService.sendMessage(user.id, conversationId, dto);
  }

  @Post(':id/read')
  @ApiOperation({ summary: '标记会话已读到指定 message_id' })
  @ApiParam({ name: 'id', description: '会话公开 conversation_id' })
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') conversationId: string,
    @Body() dto: ReadConversationDto,
  ): Promise<{ conversation_id: string; message_id: string; read_at: Date }> {
    return this.chatService.markRead(user.id, conversationId, dto);
  }
}

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Chat 会话与消息')
@Controller('messages')
export class MessagesController {
  constructor(private readonly chatService: ChatService) {}

  @Delete(':id')
  @ApiOperation({ summary: '仅隐藏当前用户本地的消息副本，不影响其他成员' })
  @ApiParam({ name: 'id', description: '消息公开 message_id' })
  hideMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') messageId: string,
  ): Promise<{ hidden: true }> {
    return this.chatService.hideMessage(user.id, messageId);
  }

  @Post(':id/recall')
  @ApiOperation({ summary: '发送者在两分钟内撤回自己的非 SYSTEM 消息' })
  @ApiParam({ name: 'id', description: '消息公开 message_id' })
  recallMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') messageId: string,
  ): Promise<MessageResponse> {
    return this.chatService.recallMessage(user.id, messageId);
  }
}

@UseGuards(AccessTokenGuard)
@ApiBearerAuth()
@ApiTags('Chat 会话与消息')
@Controller('families/current')
export class FamilyConversationController {
  constructor(private readonly chatService: ChatService) {}

  @Get('conversation')
  @ApiOperation({ summary: '创建或获取当前家庭的唯一家庭群聊会话' })
  getCurrentFamilyConversation(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ConversationResponse> {
    return this.chatService.getCurrentFamilyConversation(user.id);
  }
}
