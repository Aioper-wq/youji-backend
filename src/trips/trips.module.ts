import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { ChatModule } from '../chat/chat.module';
import { CompletionModule } from '../completion/completion.module';
import { ExplorersModule } from '../explorers/explorers.module';
import { FamiliesModule } from '../families/families.module';
import { TasksModule } from '../tasks/tasks.module';
import { UsersModule } from '../users/users.module';
import { TripRepository } from './repositories/trip.repository';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';

@Module({
  imports: [
    TasksModule,
    ExplorersModule,
    FamiliesModule,
    UsersModule,
    CompletionModule,
    ChatModule,
    JwtModule.register({}),
  ],
  controllers: [TripsController],
  providers: [TripsService, TripRepository, AccessTokenGuard],
})
export class TripsModule {}
