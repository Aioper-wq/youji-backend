import { forwardRef, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AuthModule } from '../auth/auth.module';
import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { FamiliesModule } from '../families/families.module';
import { FriendsModule } from '../friends/friends.module';
import { RecordsModule } from '../records/records.module';
import { TasksModule } from '../tasks/tasks.module';
import { TicketsModule } from '../tickets/tickets.module';
import { UsersModule } from '../users/users.module';
import { MediaModule } from '../media/media.module';
import {
  ChatController,
  FamilyConversationController,
  MessagesController,
} from './chat.controller';
import { ChatGateway } from './chat.gateway';
import { ChatRealtimeEventsService } from './chat-realtime-events.service';
import { ChatService } from './chat.service';
import { ChatRepository } from './repositories/chat.repository';

@Module({
  imports: [
    forwardRef(() => AuthModule),
    forwardRef(() => FamiliesModule),
    forwardRef(() => FriendsModule),
    forwardRef(() => UsersModule),
    forwardRef(() => RecordsModule),
    forwardRef(() => TicketsModule),
    forwardRef(() => TasksModule),
    forwardRef(() => MediaModule),
    JwtModule.register({}),
  ],
  controllers: [ChatController, MessagesController, FamilyConversationController],
  providers: [
    ChatService,
    ChatRepository,
    ChatRealtimeEventsService,
    ChatGateway,
    AccessTokenGuard,
  ],
  exports: [ChatService],
})
export class ChatModule {}
