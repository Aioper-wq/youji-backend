import { JwtModule } from '@nestjs/jwt';
import { forwardRef, Module } from '@nestjs/common';

import { AuthRateLimitGuard } from '../common/guards/auth-rate-limit.guard';
import { UsersModule } from '../users/users.module';
import { AccessTokenValidationService } from './access-token-validation.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccessTokenGuard } from './guards/access-token.guard';

@Module({
  imports: [forwardRef(() => UsersModule), JwtModule.register({})],
  controllers: [AuthController],
  providers: [AuthService, AccessTokenGuard, AccessTokenValidationService, AuthRateLimitGuard],
  exports: [AccessTokenGuard, AccessTokenValidationService],
})
export class AuthModule {}
