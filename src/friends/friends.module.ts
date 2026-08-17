import { forwardRef, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { UsersModule } from '../users/users.module';
import { BlocksController, FriendsController } from './friends.controller';
import { FriendRepository } from './repositories/friend.repository';
import { FriendsService } from './friends.service';

@Module({
  imports: [forwardRef(() => UsersModule), JwtModule.register({})],
  controllers: [FriendsController, BlocksController],
  providers: [FriendsService, FriendRepository, AccessTokenGuard],
  exports: [FriendsService],
})
export class FriendsModule {}
