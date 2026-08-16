import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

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

@ApiTags('Auth 认证')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: '手机号或邮箱注册' })
  @UseGuards(AuthRateLimitGuard)
  register(@Body() dto: RegisterDto): Promise<TokenPairResponse> {
    return this.authService.register(dto);
  }

  @Post('login')
  @ApiOperation({ summary: '账号密码登录' })
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  login(@Body() dto: LoginDto): Promise<TokenPairResponse> {
    return this.authService.login(dto);
  }

  @Post('code')
  @ApiOperation({ summary: '预留：发送验证码（暂未接入通道）' })
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  @UseGuards(AuthRateLimitGuard)
  requestVerificationCode(@Body() dto: RequestVerificationCodeDto): never {
    return this.authService.reserveVerificationCode(dto);
  }

  @Post('code/login')
  @ApiOperation({ summary: '预留：验证码登录（暂未启用）' })
  @HttpCode(HttpStatus.NOT_IMPLEMENTED)
  @UseGuards(AuthRateLimitGuard)
  loginWithVerificationCode(@Body() dto: VerificationCodeLoginDto): never {
    return this.authService.loginWithVerificationCode(dto);
  }

  @Post('refresh')
  @ApiOperation({ summary: '刷新 Access Token 与 Refresh Token' })
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthRateLimitGuard)
  refresh(@Body() dto: RefreshTokenDto): Promise<TokenPairResponse> {
    return this.authService.refresh(dto);
  }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: '退出当前登录会话' })
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccessTokenGuard)
  logout(@CurrentUser() user: AuthenticatedUser): Promise<{ logged_out: true }> {
    return this.authService.logout(user);
  }
}
