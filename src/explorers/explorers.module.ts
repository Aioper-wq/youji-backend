import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { FamiliesModule } from '../families/families.module';
import { UsersModule } from '../users/users.module';
import { ExplorersController } from './explorers.controller';
import { ExplorersService } from './explorers.service';
import { ExplorerRepository } from './repositories/explorer.repository';

@Module({
  imports: [FamiliesModule, UsersModule, JwtModule.register({})],
  controllers: [ExplorersController],
  providers: [ExplorersService, ExplorerRepository, AccessTokenGuard],
  exports: [ExplorersService],
})
export class ExplorersModule {}
