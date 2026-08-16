import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ListTicketsQueryDto } from './dto/list-tickets-query.dto';
import { TicketsService, type TicketFolderResponse, type TicketResponse } from './tickets.service';

@UseGuards(AccessTokenGuard)
@ApiTags('Ticket 数字票根')
@ApiBearerAuth()
@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  @ApiOperation({ summary: '查询当前用户可访问的私有数字票根' })
  listTickets(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListTicketsQueryDto,
  ): Promise<TicketResponse[]> {
    return this.ticketsService.listTickets(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: '查询私有数字票根详情' })
  @ApiParam({ name: 'id', example: 'ticket_A1B2C3D4E5F6', description: '票根公开 ticket_id' })
  getTicket(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') ticketId: string,
  ): Promise<TicketResponse> {
    return this.ticketsService.getTicket(user.id, ticketId);
  }
}

@UseGuards(AccessTokenGuard)
@ApiTags('TicketFolder 票根夹')
@ApiBearerAuth()
@Controller('ticket-folder')
export class TicketFolderController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  @ApiOperation({ summary: '查询当前用户票根夹；首次生成票根后自动创建' })
  getFolder(@CurrentUser() user: AuthenticatedUser): Promise<TicketFolderResponse | null> {
    return this.ticketsService.getFolder(user.id);
  }
}
