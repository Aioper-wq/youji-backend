import { forwardRef, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { ChatModule } from '../chat/chat.module';
import { CommunityModule } from '../community/community.module';
import { RecordsModule } from '../records/records.module';
import { UsersModule } from '../users/users.module';
import { CosService } from './cos.service';
import { MediaController } from './media.controller';
import { MediaService } from './media.service';
import { MediaRepository } from './repositories/media.repository';

@Module({
  imports: [
    forwardRef(() => RecordsModule),
    forwardRef(() => CommunityModule),
    forwardRef(() => ChatModule),
    forwardRef(() => UsersModule),
    JwtModule.register({}),
  ],
  controllers: [MediaController],
  providers: [MediaService, MediaRepository, CosService, AccessTokenGuard],
  exports: [MediaService, MediaRepository, CosService],
})
export class MediaModule {}
