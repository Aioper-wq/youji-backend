import { Module } from '@nestjs/common';

import { FamiliesModule } from '../families/families.module';
import { ExplorersController } from './explorers.controller';
import { ExplorersService } from './explorers.service';
import { ExplorerRepository } from './repositories/explorer.repository';

@Module({
  imports: [FamiliesModule],
  controllers: [ExplorersController],
  providers: [ExplorersService, ExplorerRepository],
})
export class ExplorersModule {}
