import { HttpException, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { DefaultEventsMap, Server, Socket } from 'socket.io';

import { AccessTokenValidationService } from '../auth/access-token-validation.service';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ChatRealtimeEventsService, type ChatRealtimeEvent } from './chat-realtime-events.service';
import { ChatService } from './chat.service';
import {
  SocketConversationDto,
  SocketReadConversationDto,
  SocketSendMessageDto,
} from './dto/socket-chat.dto';

type AuthenticatedSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  { user?: AuthenticatedUser }
>;

@WebSocketGateway({ namespace: '/chat' })
export class ChatGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  private server!: Server;

  private readonly logger = new Logger(ChatGateway.name);
  private readonly socketsByPublicUserId = new Map<string, Set<AuthenticatedSocket>>();
  private unsubscribeRealtimeEvents?: () => void;

  constructor(
    private readonly chatService: ChatService,
    private readonly accessTokenValidationService: AccessTokenValidationService,
    private readonly realtimeEvents: ChatRealtimeEventsService,
  ) {}

  afterInit(server: Server): void {
    server.use((socket, next) => {
      void this.authenticate(socket as AuthenticatedSocket)
        .then((user) => {
          (socket as AuthenticatedSocket).data.user = user;
          next();
        })
        .catch(() => next(new Error('UNAUTHORIZED')));
    });
  }

  onModuleInit(): void {
    this.unsubscribeRealtimeEvents = this.realtimeEvents.subscribe((event) => {
      this.deliverRealtimeEvent(event);
    });
  }

  onModuleDestroy(): void {
    this.unsubscribeRealtimeEvents?.();
  }

  async handleConnection(socket: AuthenticatedSocket): Promise<void> {
    const user = socket.data.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }
    const sockets = this.socketsByPublicUserId.get(user.userId) ?? new Set<AuthenticatedSocket>();
    sockets.add(socket);
    this.socketsByPublicUserId.set(user.userId, sockets);
    try {
      const conversationIds = await this.chatService.listConversationIdsForRealtime(user.id);
      await socket.join(conversationIds.map((conversationId) => this.roomName(conversationId)));
    } catch {
      sockets.delete(socket);
      if (sockets.size === 0) {
        this.socketsByPublicUserId.delete(user.userId);
      }
      socket.disconnect(true);
    }
  }

  handleDisconnect(socket: AuthenticatedSocket): void {
    const user = socket.data.user;
    if (!user) {
      return;
    }
    const sockets = this.socketsByPublicUserId.get(user.userId);
    sockets?.delete(socket);
    if (sockets?.size === 0) {
      this.socketsByPublicUserId.delete(user.userId);
    }
  }

  @SubscribeMessage('chat:join')
  async joinConversation(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: unknown,
  ): Promise<unknown> {
    return this.withSocketError(socket, async (user) => {
      const dto = await this.validatePayload(SocketConversationDto, payload);
      await this.chatService.getConversation(user.id, dto.conversation_id);
      await socket.join(this.roomName(dto.conversation_id));
      return { conversation_id: dto.conversation_id, joined: true };
    });
  }

  @SubscribeMessage('chat:leave')
  async leaveConversation(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: unknown,
  ): Promise<unknown> {
    return this.withSocketError(socket, async (user) => {
      const dto = await this.validatePayload(SocketConversationDto, payload);
      await this.chatService.getConversation(user.id, dto.conversation_id);
      await socket.leave(this.roomName(dto.conversation_id));
      return { conversation_id: dto.conversation_id, left: true };
    });
  }

  @SubscribeMessage('message:send')
  async sendMessage(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: unknown,
  ): Promise<unknown> {
    return this.withSocketError(socket, async (user) => {
      const dto = await this.validatePayload(SocketSendMessageDto, payload);
      return this.chatService.sendMessage(user.id, dto.conversation_id, dto.message);
    });
  }

  @SubscribeMessage('conversation:read')
  async markConversationRead(
    @ConnectedSocket() socket: AuthenticatedSocket,
    @MessageBody() payload: unknown,
  ): Promise<unknown> {
    return this.withSocketError(socket, async (user) => {
      const dto = await this.validatePayload(SocketReadConversationDto, payload);
      return this.chatService.markRead(user.id, dto.conversation_id, dto.read);
    });
  }

  private async authenticate(socket: AuthenticatedSocket): Promise<AuthenticatedUser> {
    const authToken = (socket.handshake.auth as { token?: unknown }).token;
    const authorization = socket.handshake.headers.authorization;
    const authorizationHeader = typeof authorization === 'string' ? authorization : undefined;
    const token =
      typeof authToken === 'string' && authToken.trim()
        ? authToken.startsWith('Bearer ')
          ? this.accessTokenValidationService.extractBearerToken(authToken)
          : authToken.trim()
        : this.accessTokenValidationService.extractBearerToken(authorizationHeader);
    return this.accessTokenValidationService.validate(token);
  }

  private async withSocketError<T>(
    socket: AuthenticatedSocket,
    operation: (user: AuthenticatedUser) => Promise<T>,
  ): Promise<T | { error: { status_code: number; message: string } }> {
    const user = socket.data.user;
    if (!user) {
      socket.disconnect(true);
      return this.emitSocketError(socket, 401, 'UNAUTHORIZED');
    }
    try {
      return await operation(user);
    } catch (error: unknown) {
      const response = this.toSocketError(error);
      return this.emitSocketError(socket, response.statusCode, response.message);
    }
  }

  private async validatePayload<T extends object>(type: new () => T, payload: unknown): Promise<T> {
    const dto = plainToInstance(type, payload ?? {});
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
      validationError: { target: false, value: false },
    });
    if (errors.length > 0) {
      throw new HttpException('Socket 事件参数无效', 400);
    }
    return dto;
  }

  private deliverRealtimeEvent(event: ChatRealtimeEvent): void {
    if (event.type === 'conversation:access_revoked') {
      const sockets = this.socketsByPublicUserId.get(event.user_id);
      for (const socket of sockets ?? []) {
        void socket.leave(this.roomName(event.conversation_id));
        socket.emit('conversation:updated', {
          conversation_id: event.conversation_id,
          access_revoked: true,
        });
      }
      return;
    }
    this.server.to(this.roomName(event.conversation_id)).emit(event.type, event);
  }

  private emitSocketError(
    socket: AuthenticatedSocket,
    statusCode: number,
    message: string,
  ): { error: { status_code: number; message: string } } {
    const payload = { error: { status_code: statusCode, message } };
    socket.emit('error', payload);
    return payload;
  }

  private toSocketError(error: unknown): { statusCode: number; message: string } {
    if (error instanceof HttpException) {
      const response = error.getResponse();
      const message =
        typeof response === 'object' && response !== null && 'message' in response
          ? String(response.message)
          : error.message;
      return { statusCode: error.getStatus(), message };
    }
    this.logger.error('未预期的 Socket 聊天错误');
    return { statusCode: 500, message: '聊天服务暂时不可用' };
  }

  private roomName(conversationId: string): string {
    return `conversation:${conversationId}`;
  }
}
