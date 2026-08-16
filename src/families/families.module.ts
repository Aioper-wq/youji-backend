import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module';
import { FamiliesController } from './families.controller';
import { FamiliesService } from './families.service';
import { FamilyRepository } from './repositories/family.repository';

@Module({
  imports: [UsersModule],
  controllers: [FamiliesController],
  providers: [FamiliesService, FamilyRepository],
  exports: [FamiliesService, FamilyRepository],
})
export class FamiliesModule {}
