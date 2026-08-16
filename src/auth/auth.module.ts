import { JwtModule } from '@nestjs/jwt';
import { Module } from '@nestjs/common';

import { AuthRateLimitGuard } from '../common/guards/auth-rate-limit.guard';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccessTokenGuard } from './guards/access-token.guard';

@Module({
  imports: [UsersModule, JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, AccessTokenGuard, AuthRateLimitGuard],
  exports: [AccessTokenGuard],
})
export class AuthModule {}
