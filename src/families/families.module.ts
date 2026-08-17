import { forwardRef, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { ChatModule } from '../chat/chat.module';
import { UsersModule } from '../users/users.module';
import { FamiliesController } from './families.controller';
import { FamiliesService } from './families.service';
import { FamilyRepository } from './repositories/family.repository';

@Module({
  imports: [forwardRef(() => UsersModule), forwardRef(() => ChatModule), JwtModule.register({})],
  controllers: [FamiliesController],
  providers: [FamiliesService, FamilyRepository, AccessTokenGuard],
  exports: [FamiliesService, FamilyRepository],
})
export class FamiliesModule {}
