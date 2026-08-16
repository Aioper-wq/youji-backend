import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { FamiliesModule } from '../families/families.module';
import { UsersModule } from '../users/users.module';
import { RecordRepository } from './repositories/record.repository';
import { RecordsController } from './records.controller';
import { RecordsService } from './records.service';

@Module({
  imports: [FamiliesModule, UsersModule, JwtModule.register({})],
  controllers: [RecordsController],
  providers: [RecordsService, RecordRepository, AccessTokenGuard],
  exports: [RecordsService, RecordRepository],
})
export class RecordsModule {}
