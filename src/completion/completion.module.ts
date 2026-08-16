import { Module } from '@nestjs/common';

import { AchievementsModule } from '../achievements/achievements.module';
import { FamiliesModule } from '../families/families.module';
import { CompletionService } from './completion.service';

@Module({
  imports: [FamiliesModule, AchievementsModule],
  providers: [CompletionService],
  exports: [CompletionService],
})
export class CompletionModule {}
