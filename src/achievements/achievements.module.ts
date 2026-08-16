import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { ExplorersModule } from '../explorers/explorers.module';
import { UsersModule } from '../users/users.module';
import { AchievementsController } from './achievements.controller';
import { AchievementsService } from './achievements.service';
import { BadgeRepository } from './repositories/badge.repository';

@Module({
  imports: [ExplorersModule, UsersModule, JwtModule.register({})],
  controllers: [AchievementsController],
  providers: [AchievementsService, BadgeRepository, AccessTokenGuard],
  exports: [AchievementsService],
})
export class AchievementsModule {}
