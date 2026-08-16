import { ForbiddenException } from '@nestjs/common';
import { ExplorerType, TicketStyle } from '@prisma/client';

import type { FamiliesService } from '../src/families/families.service';
import type { TicketDetail, TicketRepository } from '../src/tickets/repositories/ticket.repository';
import { TicketsService } from '../src/tickets/tickets.service';

const ownerUserId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const otherUserId = '1e384cb5-8018-446d-9baa-1c2031d714b2';

const ticketDetail = (overrides: Partial<TicketDetail> = {}): TicketDetail =>
  ({
    id: 'ticket-db-id',
    ticketId: 'ticket_1234567890ABCDEF',
    ticketNumber: 'EXP-20260816-1234567890ABCDEF',
    userId: ownerUserId,
    familyId: null,
    explorerId: 'e390c452-91d1-467a-9303-452a488a4a39',
    recordId: 'r0e384cb5-8018-446d-9baa-1c2031d714b2',
    tripTaskId: 'b0e384cb5-8018-446d-9baa-1c2031d714b2',
    taskId: 'f0e384cb5-8018-446d-9baa-1c2031d714b2',
    placeId: 'a0e384cb5-8018-446d-9baa-1c2031d714b2',
    seriesId: null,
    title: '湖北省博物馆探索',
    subtitle: null,
    ticketStyle: TicketStyle.MUSEUM,
    category: 'MUSEUM',
    completedAt: new Date('2026-08-16T08:00:00.000Z'),
    createdAt: new Date('2026-08-16T08:00:00.000Z'),
    deletedAt: null,
    user: { userId: 'YJOWNER' },
    family: null,
    explorer: {
      id: 'e390c452-91d1-467a-9303-452a488a4a39',
      name: '小鹿',
      type: ExplorerType.PERSONAL,
    },
    record: { recordId: 'record_1234567890ABCDEF', title: '湖北省博物馆探索' },
    task: { taskId: 'task_1234567890ABCDEF12', title: '湖北省博物馆探索' },
    place: { placeId: 'place_1234567890ABCDEF1', name: '湖北省博物馆' },
    series: null,
    ...overrides,
  }) as TicketDetail;

describe('TicketsService', () => {
  const ticketRepository = {
    findActiveByTicketId: jest.fn(),
    listAccessibleForUser: jest.fn(),
    findFolderByUserId: jest.fn(),
  } as unknown as TicketRepository;
  const familiesService = { assertActiveMembership: jest.fn() } as unknown as FamiliesService;
  let service: TicketsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TicketsService(ticketRepository, familiesService);
  });

  it('does not expose a private ticket to another user', async () => {
    jest.mocked(ticketRepository.findActiveByTicketId).mockResolvedValue(ticketDetail());

    await expect(service.getTicket(otherUserId, 'ticket_1234567890ABCDEF')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('maps a permitted ticket to its public API shape', async () => {
    jest.mocked(ticketRepository.findActiveByTicketId).mockResolvedValue(ticketDetail());

    const result = await service.getTicket(ownerUserId, 'ticket_1234567890ABCDEF');

    expect(result).toMatchObject({
      ticket_id: 'ticket_1234567890ABCDEF',
      ticket_style: TicketStyle.MUSEUM,
      record: { record_id: 'record_1234567890ABCDEF' },
    });
  });
});
