import { Injectable } from '@nestjs/common';
import { PlaceStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import type { ListPlacesQueryDto } from '../dto/list-places-query.dto';

const placeSelect = {
  id: true,
  placeId: true,
  name: true,
  subtitle: true,
  description: true,
  category: true,
  country: true,
  province: true,
  city: true,
  district: true,
  address: true,
  latitude: true,
  longitude: true,
  cover: true,
  openingHours: true,
  reservationRequired: true,
  officialUrl: true,
  contactPhone: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PlaceSelect;

export type PlaceDetail = Prisma.PlaceGetPayload<{ select: typeof placeSelect }>;

@Injectable()
export class PlaceRepository {
  constructor(private readonly prisma: PrismaService) {}

  findActiveByPlaceId(placeId: string): Promise<PlaceDetail | null> {
    return this.prisma.place.findFirst({
      where: { placeId, deletedAt: null },
      select: placeSelect,
    });
  }

  findPublishedByPlaceId(placeId: string): Promise<PlaceDetail | null> {
    return this.prisma.place.findFirst({
      where: { placeId, status: PlaceStatus.PUBLISHED, deletedAt: null },
      select: placeSelect,
    });
  }

  listPublished(query: ListPlacesQueryDto): Promise<PlaceDetail[]> {
    return this.prisma.place.findMany({
      where: {
        status: PlaceStatus.PUBLISHED,
        deletedAt: null,
        ...(query.category ? { category: query.category } : {}),
        ...(query.city ? { city: query.city.trim() } : {}),
      },
      select: placeSelect,
      orderBy: [{ city: 'asc' }, { name: 'asc' }],
    });
  }

  create(data: Prisma.PlaceCreateInput): Promise<PlaceDetail> {
    return this.prisma.place.create({ data, select: placeSelect });
  }

  update(id: string, data: Prisma.PlaceUpdateInput): Promise<PlaceDetail> {
    return this.prisma.place.update({ where: { id }, data, select: placeSelect });
  }
}
