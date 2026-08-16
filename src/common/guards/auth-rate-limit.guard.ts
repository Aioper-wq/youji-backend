import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { RequestWithContext } from '../interfaces/request-with-context.interface';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  constructor(
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithContext>();
    const forwardedFor = request.headers['x-forwarded-for'];
    const ip = Array.isArray(forwardedFor)
      ? forwardedFor[0]
      : forwardedFor?.split(',')[0]?.trim() || request.ip || 'unknown';
    const windowSeconds = this.configService.getOrThrow<number>('AUTH_RATE_LIMIT_WINDOW_SECONDS');
    const max = this.configService.getOrThrow<number>('AUTH_RATE_LIMIT_MAX');
    const key = `rate-limit:auth:${request.path}:${ip}`;
    const redis = this.redisService.client;
    const count = await redis.incr(key);

    if (count === 1) {
      await redis.expire(key, windowSeconds);
    }

    if (count > max) {
      throw new HttpException('操作过于频繁，请稍后再试', HttpStatus.TOO_MANY_REQUESTS);
    }

    return true;
  }
}
