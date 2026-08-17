import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { AchievementsModule } from '../achievements/achievements.module';
import { AdminGuard } from '../common/guards/admin.guard';
import { PlacesModule } from '../places/places.module';
import { TasksModule } from '../tasks/tasks.module';
import { UsersModule } from '../users/users.module';
import { SeriesController } from './series.controller';
import { SeriesService } from './series.service';
import { SeriesRepository } from './repositories/series.repository';

@Module({
  imports: [PlacesModule, TasksModule, UsersModule, AchievementsModule, JwtModule.register({})],
  controllers: [SeriesController],
  providers: [SeriesService, SeriesRepository, AccessTokenGuard, AdminGuard],
  exports: [SeriesRepository],
})
export class SeriesModule {}
