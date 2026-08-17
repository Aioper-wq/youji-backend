import { forwardRef, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { FamiliesModule } from '../families/families.module';
import { UsersModule } from '../users/users.module';
import { TicketRepository } from './repositories/ticket.repository';
import { TicketFolderController, TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [
    forwardRef(() => FamiliesModule),
    forwardRef(() => UsersModule),
    JwtModule.register({}),
  ],
  controllers: [TicketsController, TicketFolderController],
  providers: [TicketsService, TicketRepository, AccessTokenGuard],
  exports: [TicketsService, TicketRepository],
})
export class TicketsModule {}
