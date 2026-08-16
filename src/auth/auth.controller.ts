import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';

import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AuthRateLimitGuard } from '../common/guards/auth-rate-limit.guard';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { RequestVerificationCodeDto } from './dto/request-verification-code.dto';
import { VerificationCodeLoginDto } from './dto/verification-code-login.dto';
import { AccessTokenGuard } from './guards/access-token.guard';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
import { AuthService, type TokenPairResponse } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @UseGuards(AuthRateLimitGuard)
  register(@Body() dto: RegisterDto): Promise<TokenPairResponse> {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  login(@Body() dto: LoginDto): Promise<TokenPairResponse> {
    return this.authService.login(dto);
  }

  @Post('code')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  @UseGuards(AuthRateLimitGuard)
  requestVerificationCode(@Body() dto: RequestVerificationCodeDto): never {
    return this.authService.reserveVerificationCode(dto);
  }

  @Post('code/login')
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  @UseGuards(AuthRateLimitGuard)
  loginWithVerificationCode(@Body() dto: VerificationCodeLoginDto): never {
    return this.authService.loginWithVerificationCode(dto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  refresh(@Body() dto: RefreshTokenDto): Promise<TokenPairResponse> {
    return this.authService.refresh(dto);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccessTokenGuard)
  logout(@CurrentUser() user: AuthenticatedUser): Promise<{ logged_out: true }> {
    return this.authService.logout(user);
  }
}
