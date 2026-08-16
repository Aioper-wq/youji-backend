import { Injectable } from '@nestjs/common';
import { ExplorationSeriesStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { ListSeriesQueryDto } from '../dto/list-series-query.dto';

const seriesDetailInclude = {
  items: {
    orderBy: { sort: 'asc' },
    include: {
      place: {
        select: {
          placeId: true,
          name: true,
        },
      },
      task: {
        select: {
          taskId: true,
          title: true,
        },
      },
    },
  },
} satisfies Prisma.ExplorationSeriesInclude;

export type SeriesDetail = Prisma.ExplorationSeriesGetPayload<{
  include: typeof seriesDetailInclude;
}>;

@Injectable()
export class SeriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveBySeriesId(seriesId: string): Promise<SeriesDetail | null> {
    return this.prisma.explorationSeries.findFirst({
      where: { seriesId, deletedAt: null },
      include: seriesDetailInclude,
    });
  }

  findPublishedBySeriesId(seriesId: string): Promise<SeriesDetail | null> {
    return this.prisma.explorationSeries.findFirst({
      where: { seriesId, status: ExplorationSeriesStatus.PUBLISHED, deletedAt: null },
      include: seriesDetailInclude,
    });
  }

  listPublished(query: ListSeriesQueryDto): Promise<SeriesDetail[]> {
    return this.prisma.explorationSeries.findMany({
      where: {
        status: ExplorationSeriesStatus.PUBLISHED,
        deletedAt: null,
        ...(query.category ? { category: query.category.trim().toUpperCase() } : {}),
      },
      include: seriesDetailInclude,
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
    });
  }

  create(data: Prisma.ExplorationSeriesCreateInput): Promise<SeriesDetail> {
    return this.prisma.explorationSeries.create({ data, include: seriesDetailInclude });
  }

  update(id: string, data: Prisma.ExplorationSeriesUpdateInput): Promise<SeriesDetail> {
    return this.prisma.explorationSeries.update({
      where: { id },
      data,
      include: seriesDetailInclude,
    });
  }
}
