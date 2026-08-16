import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { RequestWithContext } from '../../common/interfaces/request-with-context.interface';
import { RedisService } from '../../redis/redis.service';
import { UserRepository } from '../../users/repositories/user.repository';
import type { TokenPayload } from '../interfaces/token-payload.interface';

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly userRepository: UserRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const token = this.extractBearerToken(request.headers.authorization);

    try {
      const payload = await this.jwtService.verifyAsync<TokenPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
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

      request.user = {
        id: payload.sub,
        userId: payload.userId,
        sessionId: payload.sid,
      };
      return true;
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }

      throw new UnauthorizedException('访问令牌无效或已过期');
    }
  }

  private extractBearerToken(header?: string): string {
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
