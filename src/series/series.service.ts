import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ExplorationSeriesRuleType, ExplorationSeriesStatus, Prisma } from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { PlaceRepository } from '../places/repositories/place.repository';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { CreateSeriesDto } from './dto/create-series.dto';
import { CreateSeriesItemDto } from './dto/create-series-item.dto';
import { ListSeriesQueryDto } from './dto/list-series-query.dto';
import { UpdateSeriesDto } from './dto/update-series.dto';
import { SeriesRepository, type SeriesDetail } from './repositories/series.repository';

export interface SeriesResponse {
  series_id: string;
  name: string;
  subtitle: string | null;
  cover: string | null;
  description: string | null;
  category: string | null;
  rule_type: SeriesDetail['ruleType'];
  target_count: number | null;
  status: SeriesDetail['status'];
  items: Array<{
    place: { place_id: string; name: string } | null;
    task: { task_id: string; title: string } | null;
    sort: number;
    required: boolean;
  }>;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class SeriesService {
  constructor(
    private readonly seriesRepository: SeriesRepository,
    private readonly placeRepository: PlaceRepository,
    private readonly taskRepository: TaskRepository,
  ) {}

  async createSeries(dto: CreateSeriesDto): Promise<SeriesResponse> {
    const status = dto.status ?? ExplorationSeriesStatus.DRAFT;
    const items = await this.resolveItems(
      dto.items ?? [],
      status === ExplorationSeriesStatus.PUBLISHED,
    );
    const targetCount = this.resolvePublishedTargetCount(
      dto.rule_type,
      status,
      dto.target_count,
      dto.category,
      items,
    );
    const series = await this.seriesRepository.create({
      seriesId: await this.generateSeriesId(),
      name: dto.name,
      ruleType: dto.rule_type,
      ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle || null } : {}),
      ...(dto.cover !== undefined ? { cover: dto.cover || null } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.category !== undefined ? { category: dto.category || null } : {}),
      ...(targetCount !== undefined ? { targetCount } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(items.length > 0 ? { items: { create: items } } : {}),
    });

    return this.toResponse(series);
  }

  async listSeries(query: ListSeriesQueryDto): Promise<SeriesResponse[]> {
    const series = await this.seriesRepository.listPublished(query);
    return series.map((item) => this.toResponse(item));
  }

  async getSeries(seriesId: string): Promise<SeriesResponse> {
    const series = await this.seriesRepository.findPublishedBySeriesId(seriesId);
    if (!series) {
      throw new NotFoundException('探索系列不存在或尚未发布');
    }

    return this.toResponse(series);
  }

  async updateSeries(seriesId: string, dto: UpdateSeriesDto): Promise<SeriesResponse> {
    const series = await this.requireActiveSeries(seriesId);
    const targetStatus = dto.status ?? series.status;
    const targetRuleType = dto.rule_type ?? series.ruleType;
    const targetCategory = dto.category ?? series.category ?? undefined;
    const targetCount = this.resolvePublishedTargetCount(
      targetRuleType,
      targetStatus,
      dto.target_count ?? series.targetCount ?? undefined,
      targetCategory,
      series.items,
    );
    if (targetStatus === ExplorationSeriesStatus.PUBLISHED) {
      await this.assertExistingItemsPublishable(series);
    }

    const data = {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.rule_type !== undefined ? { ruleType: dto.rule_type } : {}),
      ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle || null } : {}),
      ...(dto.cover !== undefined ? { cover: dto.cover || null } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.category !== undefined ? { category: dto.category || null } : {}),
      ...(targetCount !== undefined ? { targetCount } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    };
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }

    const updatedSeries = await this.seriesRepository.update(series.id, data);
    return this.toResponse(updatedSeries);
  }

  private async requireActiveSeries(seriesId: string): Promise<SeriesDetail> {
    const series = await this.seriesRepository.findActiveBySeriesId(seriesId);
    if (!series) {
      throw new NotFoundException('探索系列不存在或已删除');
    }

    return series;
  }

  private async resolveItems(
    items: CreateSeriesItemDto[],
    publishedOnly: boolean,
  ): Promise<Prisma.ExplorationSeriesItemCreateWithoutSeriesInput[]> {
    const referenceKeys = new Set<string>();

    return Promise.all(
      items.map(async (item) => {
        if (!item.place_id && !item.task_id) {
          throw new BadRequestException('系列定义项至少关联一个地点或任务');
        }

        const place = item.place_id
          ? await this.requirePlace(item.place_id, publishedOnly)
          : undefined;
        const task = item.task_id ? await this.requireTask(item.task_id, publishedOnly) : undefined;
        const keys = [place ? `place:${place.id}` : null, task ? `task:${task.id}` : null].filter(
          (value): value is string => Boolean(value),
        );
        if (keys.some((key) => referenceKeys.has(key))) {
          throw new BadRequestException('同一系列不能重复关联地点或任务');
        }
        keys.forEach((key) => referenceKeys.add(key));

        return {
          ...(place ? { place: { connect: { id: place.id } } } : {}),
          ...(task ? { task: { connect: { id: task.id } } } : {}),
          sort: item.sort,
          required: item.required ?? true,
        };
      }),
    );
  }

  private async assertExistingItemsPublishable(series: SeriesDetail): Promise<void> {
    await Promise.all(
      series.items.flatMap((item) => [
        ...(item.place ? [this.requirePlace(item.place.placeId, true)] : []),
        ...(item.task ? [this.requireTask(item.task.taskId, true)] : []),
      ]),
    );
  }

  private resolvePublishedTargetCount(
    ruleType: ExplorationSeriesRuleType,
    status: ExplorationSeriesStatus,
    targetCount: number | undefined,
    category: string | undefined,
    items: Array<{ required?: boolean }>,
  ): number | undefined {
    if (status !== ExplorationSeriesStatus.PUBLISHED) {
      return targetCount;
    }

    if (
      ruleType === ExplorationSeriesRuleType.COUNT ||
      ruleType === ExplorationSeriesRuleType.UNIQUE_PLACE_COUNT
    ) {
      if (!targetCount) {
        throw new BadRequestException('已发布系列必须设置大于 0 的目标数量');
      }
      return targetCount;
    }

    if (ruleType === ExplorationSeriesRuleType.CATEGORY_COUNT) {
      if (!targetCount || !category) {
        throw new BadRequestException('已发布分类系列必须设置分类和大于 0 的目标数量');
      }
      return targetCount;
    }

    if (ruleType === ExplorationSeriesRuleType.DESIGNATED_PLACE_LIST) {
      const requiredCount = items.filter((item) => item.required ?? true).length;
      if (requiredCount === 0) {
        throw new BadRequestException('已发布指定地点系列至少需要一个必达定义项');
      }
      if (targetCount && targetCount > requiredCount) {
        throw new BadRequestException('指定地点系列目标数量不能超过必达定义项数量');
      }
      return targetCount ?? requiredCount;
    }

    return targetCount;
  }

  private async requirePlace(placeId: string, publishedOnly: boolean) {
    const place = publishedOnly
      ? await this.placeRepository.findPublishedByPlaceId(placeId)
      : await this.placeRepository.findActiveByPlaceId(placeId);
    if (!place) {
      throw new NotFoundException('系列关联地点不存在或不可用');
    }

    return place;
  }

  private async requireTask(taskId: string, publishedOnly: boolean) {
    const task = publishedOnly
      ? await this.taskRepository.findPublishedByTaskId(taskId)
      : await this.taskRepository.findActiveByTaskId(taskId);
    if (!task) {
      throw new NotFoundException('系列关联任务不存在或不可用');
    }

    return task;
  }

  private async generateSeriesId(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const seriesId = generatePublicId('series');
      if (!(await this.seriesRepository.findActiveBySeriesId(seriesId))) {
        return seriesId;
      }
    }

    throw new ConflictException('系列公开标识生成冲突，请重试');
  }

  private toResponse(series: SeriesDetail): SeriesResponse {
    return {
      series_id: series.seriesId,
      name: series.name,
      subtitle: series.subtitle,
      cover: series.cover,
      description: series.description,
      category: series.category,
      rule_type: series.ruleType,
      target_count: series.targetCount,
      status: series.status,
      items: series.items.map((item) => ({
        place: item.place
          ? {
              place_id: item.place.placeId,
              name: item.place.name,
            }
          : null,
        task: item.task
          ? {
              task_id: item.task.taskId,
              title: item.task.title,
            }
          : null,
        sort: item.sort,
        required: item.required,
      })),
      created_at: series.createdAt,
      updated_at: series.updatedAt,
    };
  }
}
