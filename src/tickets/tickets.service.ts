import {
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type TicketStyle } from '@prisma/client';

import { FamiliesService } from '../families/families.service';
import { ListTicketsQueryDto } from './dto/list-tickets-query.dto';
import { TicketRepository, type TicketDetail } from './repositories/ticket.repository';

export interface TicketResponse {
  ticket_id: string;
  ticket_number: string;
  user_id: string;
  family: { family_id: string; name: string } | null;
  explorer: { explorer_id: string; name: string; type: TicketDetail['explorer']['type'] };
  record: { record_id: string; title: string };
  task: { task_id: string; title: string };
  place: { place_id: string; name: string };
  series: { series_id: string; name: string } | null;
  title: string;
  subtitle: string | null;
  ticket_style: TicketStyle;
  category: string;
  completed_at: Date;
  created_at: Date;
}

export interface TicketFolderResponse {
  folder_id: string;
  level: number;
  ticket_count: number;
  unlocked_at: Date;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class TicketsService {
  constructor(
    private readonly ticketRepository: TicketRepository,
    @Inject(forwardRef(() => FamiliesService))
    private readonly familiesService: FamiliesService,
  ) {}

  async listTickets(userId: string, query: ListTicketsQueryDto): Promise<TicketResponse[]> {
    const tickets = await this.ticketRepository.listAccessibleForUser(userId, query);
    return tickets.map((ticket) => this.toResponse(ticket));
  }

  async getTicket(userId: string, ticketId: string): Promise<TicketResponse> {
    const ticket = await this.ticketRepository.findActiveByTicketId(ticketId);
    if (!ticket) {
      throw new NotFoundException('数字票根不存在或已删除');
    }
    await this.assertCanView(ticket, userId);
    return this.toResponse(ticket);
  }

  async getFolder(userId: string): Promise<TicketFolderResponse | null> {
    const folder = await this.ticketRepository.findFolderByUserId(userId);
    return folder
      ? {
          folder_id: folder.folderId,
          level: folder.level,
          ticket_count: folder.ticketCount,
          unlocked_at: folder.unlockedAt,
          created_at: folder.createdAt,
          updated_at: folder.updatedAt,
        }
      : null;
  }

  private async assertCanView(ticket: TicketDetail, userId: string): Promise<void> {
    if (ticket.userId === userId) {
      return;
    }
    if (ticket.familyId) {
      await this.familiesService.assertActiveMembership(ticket.familyId, userId);
      return;
    }
    throw new ForbiddenException('无权访问该数字票根');
  }

  private toResponse(ticket: TicketDetail): TicketResponse {
    return {
      ticket_id: ticket.ticketId,
      ticket_number: ticket.ticketNumber,
      user_id: ticket.user.userId,
      family: ticket.family ? { family_id: ticket.family.id, name: ticket.family.name } : null,
      explorer: {
        explorer_id: ticket.explorer.id,
        name: ticket.explorer.name,
        type: ticket.explorer.type,
      },
      record: { record_id: ticket.record.recordId, title: ticket.record.title },
      task: { task_id: ticket.task.taskId, title: ticket.task.title },
      place: { place_id: ticket.place.placeId, name: ticket.place.name },
      series: ticket.series
        ? { series_id: ticket.series.seriesId, name: ticket.series.name }
        : null,
      title: ticket.title,
      subtitle: ticket.subtitle,
      ticket_style: ticket.ticketStyle,
      category: ticket.category,
      completed_at: ticket.completedAt,
      created_at: ticket.createdAt,
    };
  }
}
