import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Controller('health')
export class AppController {
  constructor(private readonly configService: ConfigService) {}

  @Get()
  health(): { status: string; environment: string } {
    return {
      status: 'ok',
      environment: this.configService.getOrThrow<string>('NODE_ENV'),
    };
  }
}
