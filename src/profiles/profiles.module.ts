import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CommunityModule } from '../community/community.module';
import { FriendsModule } from '../friends/friends.module';
import { UsersModule } from '../users/users.module';
import { ProfilesController } from './profiles.controller';
import { ProfileRepository } from './repositories/profile.repository';
import { ProfilesService } from './profiles.service';

@Module({
  imports: [CommunityModule, FriendsModule, UsersModule, JwtModule.register({})],
  controllers: [ProfilesController],
  providers: [ProfilesService, ProfileRepository, AccessTokenGuard],
})
export class ProfilesModule {}
