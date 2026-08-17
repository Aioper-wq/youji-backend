import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CommunityModule } from '../community/community.module';
import { PlacesModule } from '../places/places.module';
import { SeriesModule } from '../series/series.module';
import { TasksModule } from '../tasks/tasks.module';
import { UsersModule } from '../users/users.module';
import { FavoritesController } from './favorites.controller';
import { FavoriteRepository } from './repositories/favorite.repository';
import { FavoritesService } from './favorites.service';

@Module({
  imports: [
    CommunityModule,
    TasksModule,
    PlacesModule,
    SeriesModule,
    UsersModule,
    JwtModule.register({}),
  ],
  controllers: [FavoritesController],
  providers: [FavoritesService, FavoriteRepository, AccessTokenGuard],
})
export class FavoritesModule {}
