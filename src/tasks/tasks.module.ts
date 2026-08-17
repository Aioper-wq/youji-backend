import { forwardRef, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { PlacesModule } from '../places/places.module';
import { UsersModule } from '../users/users.module';
import { TaskRepository } from './repositories/task.repository';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({
  imports: [PlacesModule, forwardRef(() => UsersModule), JwtModule.register({})],
  controllers: [TasksController],
  providers: [TasksService, TaskRepository, AccessTokenGuard, AdminGuard],
  exports: [TasksService, TaskRepository],
})
export class TasksModule {}
