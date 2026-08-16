import { ConflictException } from '@nestjs/common';
import {
  ExplorerStatus,
  ExplorerType,
  PlaceCategory,
  PlaceStatus,
  TaskQuestionType,
  TaskStatus,
  TicketStyle,
  TripTaskStatus,
} from '@prisma/client';

import type { AchievementsService } from '../src/achievements/achievements.service';
import { CompletionService } from '../src/completion/completion.service';
import type { FamiliesService } from '../src/families/families.service';
import type { PrismaService } from '../src/prisma/prisma.service';

const userId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const explorerId = 'e390c452-91d1-467a-9303-452a488a4a39';
const taskId = 'f0e384cb5-8018-446d-9baa-1c2031d714b2';
const placeId = 'a0e384cb5-8018-446d-9baa-1c2031d714b2';
const tripId = 'b0e384cb5-8018-446d-9baa-1c2031d714b2';
const questionId = 'c0e384cb5-8018-446d-9baa-1c2031d714b2';

const inProgressTrip = (overrides: Record<string, unknown> = {}) =>
  ({
    id: tripId,
    tripTaskId: 'trip_1234567890ABCDEF1234',
    userId,
    familyId: null,
    explorerId,
    taskId,
    status: TripTaskStatus.IN_PROGRESS,
    family: null,
    explorer: {
      id: explorerId,
      name: '小鹿',
      type: ExplorerType.PERSONAL,
      status: ExplorerStatus.ACTIVE,
      deletedAt: null,
    },
    task: {
      id: taskId,
      title: '湖北省博物馆探索',
      subtitle: '观察编钟与青铜器',
      category: 'MUSEUM',
      status: TaskStatus.PUBLISHED,
      deletedAt: null,
      place: {
        id: placeId,
        placeId: 'place_1234567890ABCDEF12',
        name: '湖北省博物馆',
        category: PlaceCategory.MUSEUM,
        status: PlaceStatus.PUBLISHED,
        deletedAt: null,
      },
      questions: [
        {
          id: questionId,
          question: '你最喜欢哪件文物？',
          questionType: TaskQuestionType.TEXT,
          required: true,
          sort: 0,
        },
      ],
    },
    record: null,
    ...overrides,
  }) as never;

describe('CompletionService', () => {
  const tx = {
    tripTask: { updateMany: jest.fn(), findUniqueOrThrow: jest.fn() },
    record: { create: jest.fn() },
    ticketStub: { create: jest.fn(), count: jest.fn() },
    ticketFolder: { findUnique: jest.fn(), upsert: jest.fn() },
    tripTaskEvent: { create: jest.fn() },
  };
  const prisma = {
    tripTask: { findFirst: jest.fn() },
    ticketFolder: { findUnique: jest.fn() },
    seriesProgress: { findMany: jest.fn() },
    $transaction: jest.fn(),
  } as unknown as PrismaService;
  const familiesService = { assertActiveMembership: jest.fn() } as unknown as FamiliesService;
  const achievementsService = {
    resolveTicketSeriesId: jest.fn(),
    recalculateForCompletion: jest.fn(),
  } as unknown as AchievementsService;
  let service: CompletionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CompletionService(prisma, familiesService, achievementsService);
    (prisma.$transaction as unknown as jest.Mock).mockImplementation(
      async (callback: (client: typeof tx) => unknown) => callback(tx),
    );
    jest.mocked(prisma.tripTask.findFirst).mockResolvedValue(inProgressTrip());
    jest.mocked(tx.tripTask.updateMany).mockResolvedValue({ count: 1 });
    jest.mocked(tx.tripTask.findUniqueOrThrow).mockResolvedValue(inProgressTrip());
  });

  it('rejects an incomplete required answer before record and ticket creation', async () => {
    await expect(
      service.completeTrip(userId, 'trip_1234567890ABCDEF1234', { answers: [] }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.record.create).not.toHaveBeenCalled();
    expect(tx.ticketStub.create).not.toHaveBeenCalled();
    expect(tx.tripTaskEvent.create).not.toHaveBeenCalled();
  });

  it('creates the record, ticket, folder, progress and completion event in one transaction', async () => {
    jest.mocked(tx.record.create).mockResolvedValue({
      id: 'record-db-id',
      recordId: 'record_1234567890ABCDEF',
      title: '湖北省博物馆探索',
      summary: '完成探索',
      completedDate: new Date('2026-08-16T00:00:00.000Z'),
      answers: [{ id: 'answer-id' }],
      notes: [{ id: 'note-id' }],
      media: [{ id: 'media-id' }],
    });
    jest.mocked(achievementsService.resolveTicketSeriesId).mockResolvedValue(null);
    jest.mocked(tx.ticketStub.create).mockResolvedValue({
      ticketId: 'ticket_1234567890ABCDEF',
      ticketNumber: 'EXP-20260816-1234567890ABCDEF',
      title: '湖北省博物馆探索',
      ticketStyle: TicketStyle.MUSEUM,
      category: 'MUSEUM',
      completedAt: new Date('2026-08-16T08:00:00.000Z'),
    });
    jest.mocked(tx.ticketStub.count).mockResolvedValue(1);
    jest.mocked(tx.ticketFolder.findUnique).mockResolvedValue(null);
    jest.mocked(tx.ticketFolder.upsert).mockResolvedValue({
      folderId: 'folder_1234567890ABCDEF',
      level: 1,
      ticketCount: 1,
      unlockedAt: new Date('2026-08-16T08:00:00.000Z'),
    });
    jest.mocked(achievementsService.recalculateForCompletion).mockResolvedValue({
      seriesProgress: [],
      newBadges: [],
    });

    const result = await service.completeTrip(userId, 'trip_1234567890ABCDEF1234', {
      summary: '完成探索',
      answers: [{ task_question_id: questionId, answer_text: '越王勾践剑' }],
      notes: [{ content: '认真观察了青铜器。' }],
      media: [
        {
          media_type: 'IMAGE' as const,
          object_key: 'records/2026/08/bronze.jpg',
          sort: 0,
        },
      ],
    });

    expect(tx.record.create).toHaveBeenCalledTimes(1);
    expect(tx.ticketStub.create).toHaveBeenCalledTimes(1);
    expect(tx.tripTaskEvent.create).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ status: TripTaskStatus.COMPLETED, idempotent: false });
  });

  it('returns the existing completion without a second transaction', async () => {
    const completed = inProgressTrip({
      status: TripTaskStatus.COMPLETED,
      record: {
        recordId: 'record_1234567890ABCDEF',
        title: '湖北省博物馆探索',
        summary: null,
        completedDate: new Date('2026-08-16T00:00:00.000Z'),
        answers: [],
        notes: [],
        media: [],
        ticket: {
          ticketId: 'ticket_1234567890ABCDEF',
          ticketNumber: 'EXP-20260816-1234567890ABCDEF',
          title: '湖北省博物馆探索',
          ticketStyle: TicketStyle.MUSEUM,
          category: 'MUSEUM',
          completedAt: new Date('2026-08-16T08:00:00.000Z'),
          createdAt: new Date('2026-08-16T08:00:00.000Z'),
        },
      },
    });
    jest.mocked(prisma.tripTask.findFirst).mockResolvedValue(completed);
    jest.mocked(prisma.ticketFolder.findUnique).mockResolvedValue({
      id: 'folder-db-id',
      userId,
      folderId: 'folder_1234567890ABCDEF',
      level: 1,
      ticketCount: 1,
      unlockedAt: new Date('2026-08-16T08:00:00.000Z'),
      createdAt: new Date('2026-08-16T08:00:00.000Z'),
      updatedAt: new Date('2026-08-16T08:00:00.000Z'),
    });
    jest.mocked(prisma.seriesProgress.findMany).mockResolvedValue([]);

    const result = await service.completeTrip(userId, 'trip_1234567890ABCDEF1234', {});

    expect(result).toMatchObject({
      idempotent: true,
      ticket: { ticket_id: 'ticket_1234567890ABCDEF' },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(tx.record.create).not.toHaveBeenCalled();
  });

  it('rejects media metadata that contains a local absolute path', async () => {
    await expect(
      service.completeTrip(userId, 'trip_1234567890ABCDEF1234', {
        answers: [{ task_question_id: questionId, answer_text: '完成' }],
        media: [{ media_type: 'IMAGE', object_key: '/Users/test/secret.jpg', sort: 0 }],
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.record.create).not.toHaveBeenCalled();
  });
});
