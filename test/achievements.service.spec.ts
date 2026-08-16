import {
  BadgeRarity,
  BadgeRuleType,
  ExplorationSeriesRuleType,
  ExplorationSeriesStatus,
} from '@prisma/client';

import { AchievementsService } from '../src/achievements/achievements.service';
import type { ExplorersService } from '../src/explorers/explorers.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import type { BadgeRepository } from '../src/achievements/repositories/badge.repository';

const userId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const explorerId = 'e390c452-91d1-467a-9303-452a488a4a39';

describe('AchievementsService', () => {
  const prisma = {
    explorationSeries: { findMany: jest.fn(), findFirst: jest.fn() },
    seriesProgress: { findUnique: jest.fn() },
  } as unknown as PrismaService;
  const badgeRepository = {
    listActive: jest.fn(),
    listForUser: jest.fn(),
  } as unknown as BadgeRepository;
  const explorersService = { getAccessibleExplorer: jest.fn() } as unknown as ExplorersService;
  let service: AchievementsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AchievementsService(prisma, badgeRepository, explorersService);
  });

  it('calculates supported series progress and grants a matching badge once', async () => {
    const tx = {
      explorationSeries: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'series-db-id',
            seriesId: 'series_1234567890ABCDEF',
            ruleType: ExplorationSeriesRuleType.COUNT,
            targetCount: 1,
            category: 'MUSEUM',
            items: [],
          },
        ]),
      },
      ticketStub: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn() },
      seriesProgress: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({
          completedCount: 1,
          targetCount: 1,
          progressPercent: 100,
          completedAt: new Date('2026-08-16T08:00:00.000Z'),
          createdAt: new Date('2026-08-16T08:00:00.000Z'),
          updatedAt: new Date('2026-08-16T08:00:00.000Z'),
        }),
        count: jest.fn(),
      },
      badgeRule: {
        findMany: jest.fn().mockResolvedValue([
          {
            badgeId: 'badge-db-id',
            ruleType: BadgeRuleType.TICKET_COUNT,
            targetCount: 1,
            category: null,
            seriesId: null,
            uniquePlaceOnly: false,
            annualReset: false,
            badge: {
              badgeId: 'badge_first_exploration',
              name: '第一次探索',
              description: '完成第一场真实探索。',
              icon: 'badges/first-exploration.svg',
              cover: null,
              category: 'EXPLORATION',
              rarity: BadgeRarity.COMMON,
              rules: [],
            },
            series: null,
          },
        ]),
      },
      userBadge: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };

    const result = await service.recalculateForCompletion(tx as never, {
      userId,
      explorerId,
      taskId: 'task-db-id',
      placeId: 'place-db-id',
      category: 'MUSEUM',
    });

    expect(result.seriesProgress).toMatchObject([
      { series_id: 'series_1234567890ABCDEF', completed_count: 1, progress_percent: 100 },
    ]);
    expect(result.newBadges).toMatchObject([{ badge_id: 'badge_first_exploration' }]);
    expect(tx.userBadge.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true }),
    );
  });

  it('marks unimplemented seasonal rules as unsupported instead of fabricating progress', async () => {
    jest.mocked(explorersService.getAccessibleExplorer).mockResolvedValue({} as never);
    jest.mocked(prisma.explorationSeries.findFirst).mockResolvedValue({
      id: 'series-db-id',
      seriesId: 'series_1234567890ABCDEF',
      ruleType: ExplorationSeriesRuleType.SEASONAL_COUNT,
      targetCount: 3,
      status: ExplorationSeriesStatus.PUBLISHED,
      deletedAt: null,
      items: [],
    } as never);

    const result = await service.getSeriesProgress(userId, 'series_1234567890ABCDEF', explorerId);

    expect(result).toMatchObject({
      supported: false,
      completed_count: 0,
      progress_percent: 0,
      target_count: 3,
    });
  });
});
