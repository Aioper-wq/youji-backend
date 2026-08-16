import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { UsersModule } from '../users/users.module';
import { PlacesController } from './places.controller';
import { PlacesService } from './places.service';
import { PlaceRepository } from './repositories/place.repository';

@Module({
  imports: [UsersModule, JwtModule.register({})],
  controllers: [PlacesController],
  providers: [PlacesService, PlaceRepository, AccessTokenGuard, AdminGuard],
  exports: [PlacesService, PlaceRepository],
})
export class PlacesModule {}
