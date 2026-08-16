import { Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import {
  BadgeRarity,
  BadgeRuleType,
  BadgeStatus,
  ExplorationSeriesRuleType,
  ExplorationSeriesStatus,
  Prisma,
  type BadgeRule,
  type ExplorationSeries,
} from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { ExplorersService } from '../explorers/explorers.service';
import { PrismaService } from '../prisma/prisma.service';
import { ListMyBadgesQueryDto } from './dto/list-my-badges-query.dto';
import {
  BadgeRepository,
  type BadgeDetail,
  type UserBadgeDetail,
} from './repositories/badge.repository';

const SUPPORTED_SERIES_RULE_TYPES = new Set<ExplorationSeriesRuleType>([
  ExplorationSeriesRuleType.COUNT,
  ExplorationSeriesRuleType.UNIQUE_PLACE_COUNT,
  ExplorationSeriesRuleType.DESIGNATED_PLACE_LIST,
  ExplorationSeriesRuleType.CATEGORY_COUNT,
]);

type TransactionClient = Prisma.TransactionClient;

interface TicketProgressContext {
  userId: string;
  explorerId: string;
  taskId: string;
  placeId: string;
  category: string;
}

interface SeriesWithItems extends ExplorationSeries {
  items: Array<{ id: string; placeId: string | null; taskId: string | null; required: boolean }>;
}

export interface SeriesProgressResponse {
  series_id: string;
  explorer_id: string;
  rule_type: ExplorationSeriesRuleType;
  supported: boolean;
  completed_count: number;
  target_count: number | null;
  progress_percent: number;
  completed_at: Date | null;
  created_at: Date | null;
  updated_at: Date | null;
}

export interface BadgeResponse {
  badge_id: string;
  name: string;
  description: string;
  icon: string;
  cover: string | null;
  category: string;
  rarity: BadgeRarity;
  rules: Array<{
    rule_type: BadgeRuleType;
    target_count: number | null;
    category: string | null;
    series_id: string | null;
    unique_place_only: boolean;
    annual_reset: boolean;
    rule_config: unknown;
  }>;
}

export interface UserBadgeResponse extends BadgeResponse {
  user_badge_id: string;
  explorer: { explorer_id: string; name: string; type: UserBadgeDetail['explorer']['type'] };
  unlocked_at: Date;
  progress_snapshot: unknown;
}

@Injectable()
export class AchievementsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly badgeRepository: BadgeRepository,
    private readonly explorersService: ExplorersService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seedOfficialBadges();
  }

  async listBadges(): Promise<BadgeResponse[]> {
    return (await this.badgeRepository.listActive()).map((badge) => this.toBadgeResponse(badge));
  }

  async listMyBadges(userId: string, query: ListMyBadgesQueryDto): Promise<UserBadgeResponse[]> {
    if (query.explorer_id) {
      await this.explorersService.getAccessibleExplorer(userId, query.explorer_id);
    }
    const badges = await this.badgeRepository.listForUser(userId, query.explorer_id);
    return badges.map((badge) => this.toUserBadgeResponse(badge));
  }

  async getSeriesProgress(
    userId: string,
    seriesId: string,
    explorerId: string,
  ): Promise<SeriesProgressResponse> {
    await this.explorersService.getAccessibleExplorer(userId, explorerId);
    const series = await this.prisma.explorationSeries.findFirst({
      where: {
        seriesId,
        status: ExplorationSeriesStatus.PUBLISHED,
        deletedAt: null,
      },
      include: { items: { select: { id: true, placeId: true, taskId: true, required: true } } },
    });
    if (!series) {
      throw new NotFoundException('探索系列不存在或尚未发布');
    }
    if (!this.isSeriesRuleSupported(series.ruleType)) {
      return {
        series_id: series.seriesId,
        explorer_id: explorerId,
        rule_type: series.ruleType,
        supported: false,
        completed_count: 0,
        target_count: series.targetCount,
        progress_percent: 0,
        completed_at: null,
        created_at: null,
        updated_at: null,
      };
    }

    const progress = await this.prisma.seriesProgress.findUnique({
      where: { explorerId_seriesId: { explorerId, seriesId: series.id } },
    });
    const targetCount = this.resolveTargetCount(series);
    return {
      series_id: series.seriesId,
      explorer_id: explorerId,
      rule_type: series.ruleType,
      supported: true,
      completed_count: progress?.completedCount ?? 0,
      target_count: targetCount,
      progress_percent: progress?.progressPercent ?? 0,
      completed_at: progress?.completedAt ?? null,
      created_at: progress?.createdAt ?? null,
      updated_at: progress?.updatedAt ?? null,
    };
  }

  async resolveTicketSeriesId(
    tx: TransactionClient,
    context: TicketProgressContext,
  ): Promise<string | null> {
    const series = await this.findAffectedSupportedSeries(tx, context);
    return series[0]?.id ?? null;
  }

  async recalculateForCompletion(
    tx: TransactionClient,
    context: TicketProgressContext,
  ): Promise<{ seriesProgress: SeriesProgressResponse[]; newBadges: BadgeResponse[] }> {
    const series = await this.findAffectedSupportedSeries(tx, context);
    const seriesProgress = await Promise.all(
      series.map(async (item) => this.recalculateSeriesProgress(tx, item, context)),
    );
    const newBadges = await this.evaluateBadgeRules(tx, context, seriesProgress);
    return { seriesProgress, newBadges };
  }

  isSeriesRuleSupported(ruleType: ExplorationSeriesRuleType): boolean {
    return SUPPORTED_SERIES_RULE_TYPES.has(ruleType);
  }

  private async findAffectedSupportedSeries(
    tx: TransactionClient,
    context: TicketProgressContext,
  ): Promise<SeriesWithItems[]> {
    return tx.explorationSeries.findMany({
      where: {
        status: ExplorationSeriesStatus.PUBLISHED,
        deletedAt: null,
        ruleType: { in: [...SUPPORTED_SERIES_RULE_TYPES] },
        OR: [
          {
            ruleType: {
              in: [
                ExplorationSeriesRuleType.COUNT,
                ExplorationSeriesRuleType.UNIQUE_PLACE_COUNT,
                ExplorationSeriesRuleType.CATEGORY_COUNT,
              ],
            },
            OR: [{ category: null }, { category: context.category }],
          },
          {
            ruleType: ExplorationSeriesRuleType.DESIGNATED_PLACE_LIST,
            items: {
              some: {
                OR: [
                  { placeId: context.placeId, taskId: null },
                  { placeId: null, taskId: context.taskId },
                  { placeId: context.placeId, taskId: context.taskId },
                ],
              },
            },
          },
        ],
      },
      include: { items: { select: { id: true, placeId: true, taskId: true, required: true } } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  private async recalculateSeriesProgress(
    tx: TransactionClient,
    series: SeriesWithItems,
    context: TicketProgressContext,
  ): Promise<SeriesProgressResponse> {
    const targetCount = this.resolveTargetCount(series);
    if (!targetCount) {
      throw new Error(`已发布系列 ${series.seriesId} 缺少可计算目标`);
    }
    const completedCount = await this.calculateSeriesCount(tx, series, context.explorerId);
    const progressPercent = Math.min(100, Math.floor((completedCount / targetCount) * 100));
    const isCompleted = completedCount >= targetCount;
    const existing = await tx.seriesProgress.findUnique({
      where: { explorerId_seriesId: { explorerId: context.explorerId, seriesId: series.id } },
    });
    const persisted = await tx.seriesProgress.upsert({
      where: { explorerId_seriesId: { explorerId: context.explorerId, seriesId: series.id } },
      create: {
        userId: context.userId,
        explorerId: context.explorerId,
        seriesId: series.id,
        completedCount,
        targetCount,
        progressPercent,
        ...(isCompleted ? { completedAt: new Date() } : {}),
      },
      update: {
        completedCount,
        targetCount,
        progressPercent,
        ...(isCompleted && !existing?.completedAt ? { completedAt: new Date() } : {}),
      },
    });

    return {
      series_id: series.seriesId,
      explorer_id: context.explorerId,
      rule_type: series.ruleType,
      supported: true,
      completed_count: persisted.completedCount,
      target_count: persisted.targetCount,
      progress_percent: persisted.progressPercent,
      completed_at: persisted.completedAt,
      created_at: persisted.createdAt,
      updated_at: persisted.updatedAt,
    };
  }

  private async calculateSeriesCount(
    tx: TransactionClient,
    series: SeriesWithItems,
    explorerId: string,
  ): Promise<number> {
    const baseWhere = {
      explorerId,
      deletedAt: null,
      ...(series.category ? { category: series.category } : {}),
    };
    if (
      series.ruleType === ExplorationSeriesRuleType.COUNT ||
      series.ruleType === ExplorationSeriesRuleType.CATEGORY_COUNT
    ) {
      return tx.ticketStub.count({ where: baseWhere });
    }
    if (series.ruleType === ExplorationSeriesRuleType.UNIQUE_PLACE_COUNT) {
      const tickets = await tx.ticketStub.findMany({
        where: baseWhere,
        select: { placeId: true },
        distinct: ['placeId'],
      });
      return tickets.length;
    }

    const tickets = await tx.ticketStub.findMany({
      where: { explorerId, deletedAt: null },
      select: { placeId: true, taskId: true },
    });
    const requiredItems = series.items.filter((item) => item.required);
    return requiredItems.filter((item) =>
      tickets.some(
        (ticket) =>
          (!item.placeId || item.placeId === ticket.placeId) &&
          (!item.taskId || item.taskId === ticket.taskId),
      ),
    ).length;
  }

  private resolveTargetCount(series: SeriesWithItems): number | null {
    if (series.ruleType === ExplorationSeriesRuleType.DESIGNATED_PLACE_LIST) {
      return series.targetCount ?? series.items.filter((item) => item.required).length;
    }
    return series.targetCount;
  }

  private async evaluateBadgeRules(
    tx: TransactionClient,
    context: TicketProgressContext,
    seriesProgress: SeriesProgressResponse[],
  ): Promise<BadgeResponse[]> {
    const rules = await tx.badgeRule.findMany({
      where: { badge: { status: BadgeStatus.ACTIVE, deletedAt: null } },
      include: {
        badge: {
          include: {
            rules: {
              orderBy: { createdAt: 'asc' },
              include: { series: { select: { seriesId: true } } },
            },
          },
        },
        series: { select: { seriesId: true } },
      },
    });
    const newBadges: BadgeResponse[] = [];
    for (const rule of rules) {
      const progress = await this.getBadgeRuleProgress(tx, rule, context, seriesProgress);
      const target = rule.targetCount ?? 1;
      if (progress < target) {
        continue;
      }
      const result = await tx.userBadge.createMany({
        data: {
          userBadgeId: generatePublicId('ubadge'),
          userId: context.userId,
          explorerId: context.explorerId,
          badgeId: rule.badgeId,
          progressSnapshot: {
            rule_type: rule.ruleType,
            achieved_count: progress,
            target_count: target,
            category: rule.category,
            series_id: rule.series?.seriesId ?? null,
          },
        },
        skipDuplicates: true,
      });
      if (result.count === 1) {
        newBadges.push(this.toBadgeResponse(rule.badge));
      }
    }
    return newBadges;
  }

  private async getBadgeRuleProgress(
    tx: TransactionClient,
    rule: BadgeRule,
    context: TicketProgressContext,
    seriesProgress: SeriesProgressResponse[],
  ): Promise<number> {
    const currentYearStart = rule.annualReset
      ? new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1))
      : undefined;
    const ticketWhere = {
      explorerId: context.explorerId,
      deletedAt: null,
      ...(rule.category ? { category: rule.category } : {}),
      ...(currentYearStart ? { completedAt: { gte: currentYearStart } } : {}),
    };

    if (
      rule.ruleType === BadgeRuleType.TICKET_COUNT ||
      rule.ruleType === BadgeRuleType.CATEGORY_COUNT
    ) {
      if (!rule.uniquePlaceOnly) {
        return tx.ticketStub.count({ where: ticketWhere });
      }
      const tickets = await tx.ticketStub.findMany({
        where: ticketWhere,
        select: { placeId: true },
        distinct: ['placeId'],
      });
      return tickets.length;
    }
    if (rule.ruleType === BadgeRuleType.UNIQUE_PLACE_COUNT) {
      const tickets = await tx.ticketStub.findMany({
        where: ticketWhere,
        select: { placeId: true },
        distinct: ['placeId'],
      });
      return tickets.length;
    }
    if (rule.seriesId) {
      return tx.seriesProgress.count({
        where: {
          explorerId: context.explorerId,
          seriesId: rule.seriesId,
          completedAt: { not: null },
        },
      });
    }
    const inCurrentCompletion = seriesProgress.some((item) => item.completed_at !== null);
    if (inCurrentCompletion) {
      return seriesProgress.filter((item) => item.completed_at !== null).length;
    }
    return tx.seriesProgress.count({
      where: { explorerId: context.explorerId, completedAt: { not: null } },
    });
  }

  private async seedOfficialBadges(): Promise<void> {
    const definitions: Array<{
      badgeId: string;
      name: string;
      description: string;
      icon: string;
      category: string;
      rarity: BadgeRarity;
      rule: Pick<
        BadgeRule,
        'ruleType' | 'targetCount' | 'category' | 'uniquePlaceOnly' | 'annualReset'
      >;
    }> = [
      {
        badgeId: 'badge_first_exploration',
        name: '第一次探索',
        description: '完成第一场真实探索并获得数字票根。',
        icon: 'badges/first-exploration.svg',
        category: 'EXPLORATION',
        rarity: BadgeRarity.COMMON,
        rule: {
          ruleType: BadgeRuleType.TICKET_COUNT,
          targetCount: 1,
          category: null,
          uniquePlaceOnly: false,
          annualReset: false,
        },
      },
      {
        badgeId: 'badge_exploration_rookie',
        name: '探索新手',
        description: '累计获得 5 张有效数字票根。',
        icon: 'badges/exploration-rookie.svg',
        category: 'EXPLORATION',
        rarity: BadgeRarity.RARE,
        rule: {
          ruleType: BadgeRuleType.TICKET_COUNT,
          targetCount: 5,
          category: null,
          uniquePlaceOnly: false,
          annualReset: false,
        },
      },
      {
        badgeId: 'badge_museum_explorer',
        name: '博物馆探索者',
        description: '探索 5 个不同的博物馆地点。',
        icon: 'badges/museum-explorer.svg',
        category: 'MUSEUM',
        rarity: BadgeRarity.EPIC,
        rule: {
          ruleType: BadgeRuleType.CATEGORY_COUNT,
          targetCount: 5,
          category: 'MUSEUM',
          uniquePlaceOnly: true,
          annualReset: false,
        },
      },
      {
        badgeId: 'badge_series_finisher',
        name: '系列完成者',
        description: '完成任意一个探索系列。',
        icon: 'badges/series-finisher.svg',
        category: 'ACHIEVEMENT',
        rarity: BadgeRarity.RARE,
        rule: {
          ruleType: BadgeRuleType.SERIES_COMPLETE,
          targetCount: 1,
          category: null,
          uniquePlaceOnly: false,
          annualReset: false,
        },
      },
    ];

    for (const definition of definitions) {
      const badge = await this.prisma.badge.upsert({
        where: { badgeId: definition.badgeId },
        create: {
          badgeId: definition.badgeId,
          name: definition.name,
          description: definition.description,
          icon: definition.icon,
          category: definition.category,
          rarity: definition.rarity,
          status: BadgeStatus.ACTIVE,
        },
        update: {},
      });
      await this.prisma.badgeRule.upsert({
        where: { badgeId_ruleType: { badgeId: badge.id, ruleType: definition.rule.ruleType } },
        create: { badgeId: badge.id, ...definition.rule },
        update: {},
      });
    }
  }

  private toBadgeResponse(badge: BadgeDetail): BadgeResponse {
    return {
      badge_id: badge.badgeId,
      name: badge.name,
      description: badge.description,
      icon: badge.icon,
      cover: badge.cover,
      category: badge.category,
      rarity: badge.rarity,
      rules: badge.rules.map((rule) => ({
        rule_type: rule.ruleType,
        target_count: rule.targetCount,
        category: rule.category,
        series_id: rule.series?.seriesId ?? null,
        unique_place_only: rule.uniquePlaceOnly,
        annual_reset: rule.annualReset,
        rule_config: rule.ruleConfig,
      })),
    };
  }

  private toUserBadgeResponse(userBadge: UserBadgeDetail): UserBadgeResponse {
    return {
      ...this.toBadgeResponse(userBadge.badge),
      user_badge_id: userBadge.userBadgeId,
      explorer: {
        explorer_id: userBadge.explorer.id,
        name: userBadge.explorer.name,
        type: userBadge.explorer.type,
      },
      unlocked_at: userBadge.unlockedAt,
      progress_snapshot: userBadge.progressSnapshot,
    };
  }
}
