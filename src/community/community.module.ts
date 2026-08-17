import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { FriendsModule } from '../friends/friends.module';
import { RecordsModule } from '../records/records.module';
import { TicketsModule } from '../tickets/tickets.module';
import { UsersModule } from '../users/users.module';
import { CommunityController } from './community.controller';
import { CommunityRepository } from './repositories/community.repository';
import { CommunityService } from './community.service';

@Module({
  imports: [RecordsModule, TicketsModule, FriendsModule, UsersModule, JwtModule.register({})],
  controllers: [CommunityController],
  providers: [CommunityService, CommunityRepository, AccessTokenGuard],
  exports: [CommunityService, CommunityRepository],
})
export class CommunityModule {}
