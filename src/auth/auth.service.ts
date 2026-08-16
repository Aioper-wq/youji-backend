import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotImplementedException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserStatus, type User } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes, randomUUID } from 'node:crypto';

import { RedisService } from '../redis/redis.service';
import { UserRepository } from '../users/repositories/user.repository';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { RequestVerificationCodeDto } from './dto/request-verification-code.dto';
import { VerificationCodeLoginDto } from './dto/verification-code-login.dto';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
import type { TokenPayload } from './interfaces/token-payload.interface';

export interface TokenPairResponse {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {}

  async register(dto: RegisterDto): Promise<TokenPairResponse> {
    const existingUser = await this.userRepository.findByPhoneOrEmail(dto.phone, dto.email);
    if (existingUser) {
      throw new ConflictException('手机号或邮箱已注册');
    }

    const user = await this.userRepository.create({
      userId: await this.generatePermanentUserId(),
      phone: dto.phone,
      email: dto.email,
      nickname: dto.nickname || this.defaultNickname(dto.phone, dto.email),
      passwordHash: await this.hashPassword(dto.password),
    });

    return this.createSessionAndTokens(user);
  }

  async login(dto: LoginDto): Promise<TokenPairResponse> {
    const user = await this.userRepository.findByAccount(dto.account);
    if (!user || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('账号或密码错误');
    }

    this.ensureUserIsActive(user);
    await this.userRepository.updateLastLogin(user.id);
    return this.createSessionAndTokens(user);
  }

  async refresh(dto: RefreshTokenDto): Promise<TokenPairResponse> {
    let payload: TokenPayload;

    try {
      payload = await this.jwtService.verifyAsync<TokenPayload>(dto.refresh_token, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        issuer: 'youji-api',
        audience: 'youji-app',
      });
    } catch {
      throw new UnauthorizedException('刷新令牌无效或已过期');
    }

    if (payload.tokenType !== 'refresh') {
      throw new UnauthorizedException('刷新令牌类型错误');
    }

    const sessionOwnerId = await this.redisService.client.get(this.sessionKey(payload.sid));
    if (sessionOwnerId !== payload.sub) {
      throw new UnauthorizedException('登录状态已失效');
    }

    const user = await this.userRepository.findById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('用户不存在');
    }

    this.ensureUserIsActive(user);
    await this.redisService.client.del(this.sessionKey(payload.sid));
    return this.createSessionAndTokens(user);
  }

  async logout(user: AuthenticatedUser): Promise<{ logged_out: true }> {
    await this.redisService.client.del(this.sessionKey(user.sessionId));
    return { logged_out: true };
  }

  reserveVerificationCode(dto: RequestVerificationCodeDto): never {
    void dto;
    throw new NotImplementedException('验证码发送通道暂未接入');
  }

  loginWithVerificationCode(dto: VerificationCodeLoginDto): never {
    void dto;
    throw new NotImplementedException('验证码登录暂未启用');
  }

  private async createSessionAndTokens(user: User): Promise<TokenPairResponse> {
    const sessionId = randomUUID();
    const refreshTtl = this.configService.getOrThrow<number>('JWT_REFRESH_TTL_SECONDS');
    const accessTtl = this.configService.getOrThrow<number>('JWT_ACCESS_TTL_SECONDS');
    const payload: TokenPayload = {
      sub: user.id,
      userId: user.userId,
      sid: sessionId,
      tokenType: 'access',
    };

    await this.redisService.client.set(this.sessionKey(sessionId), user.id, 'EX', refreshTtl);

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: accessTtl,
        issuer: 'youji-api',
        audience: 'youji-app',
      }),
      this.jwtService.signAsync(
        { ...payload, tokenType: 'refresh' },
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
          expiresIn: refreshTtl,
          issuer: 'youji-api',
          audience: 'youji-app',
        },
      ),
    ]);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'Bearer',
      expires_in: accessTtl,
    };
  }

  private async generatePermanentUserId(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const userId = `YJ${randomBytes(9).toString('hex').toUpperCase()}`;
      const existingUser = await this.userRepository.findByUserId(userId);

      if (!existingUser) {
        return userId;
      }
    }

    throw new ConflictException('用户标识生成冲突，请重试');
  }

  private hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });
  }

  private ensureUserIsActive(user: User): void {
    if (user.status !== UserStatus.ACTIVE || user.deletedAt) {
      throw new ForbiddenException('账号当前不可登录');
    }
  }

  private defaultNickname(phone?: string, email?: string): string {
    if (phone) {
      return `探索者${phone.slice(-4)}`;
    }

    return `探索者${email?.split('@')[0] || '新用户'}`.slice(0, 64);
  }

  private sessionKey(sessionId: string): string {
    return `auth:session:${sessionId}`;
  }
}
