import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { RedisService } from '../redis/redis.service';
import { UserRepository } from '../users/repositories/user.repository';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
import type { TokenPayload } from './interfaces/token-payload.interface';

@Injectable()
export class AccessTokenValidationService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly userRepository: UserRepository,
  ) {}

  async validate(token: string): Promise<AuthenticatedUser> {
    try {
      const payload = await this.jwtService.verifyAsync<TokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_SECRET'),
        issuer: 'youji-api',
        audience: 'youji-app',
      });

      if (payload.tokenType !== 'access') {
        throw new UnauthorizedException('无效的访问令牌');
      }

      const sessionOwnerId = await this.redisService.client.get(this.sessionKey(payload.sid));
      if (sessionOwnerId !== payload.sub) {
        throw new UnauthorizedException('登录状态已失效');
      }

      const user = await this.userRepository.findById(payload.sub);
      if (!user || user.status !== 'ACTIVE') {
        throw new UnauthorizedException('账号当前不可用');
      }

      return { id: payload.sub, userId: payload.userId, sessionId: payload.sid };
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('访问令牌无效或已过期');
    }
  }

  extractBearerToken(header?: string): string {
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('缺少访问令牌');
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('缺少访问令牌');
    }
    return token;
  }

  private sessionKey(sessionId: string): string {
    return `auth:session:${sessionId}`;
  }
}
