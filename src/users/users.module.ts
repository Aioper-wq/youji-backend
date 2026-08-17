import { forwardRef, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { MediaModule } from '../media/media.module';
import { UserRepository } from './repositories/user.repository';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [forwardRef(() => MediaModule), JwtModule.register({})],
  controllers: [UsersController],
  providers: [UsersService, UserRepository, AccessTokenGuard],
  exports: [UsersService, UserRepository],
})
export class UsersModule {}
