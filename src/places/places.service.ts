import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PlaceStatus } from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { CreatePlaceDto } from './dto/create-place.dto';
import { ListPlacesQueryDto } from './dto/list-places-query.dto';
import { UpdatePlaceDto } from './dto/update-place.dto';
import { PlaceRepository, type PlaceDetail } from './repositories/place.repository';

export interface PlaceResponse {
  place_id: string;
  name: string;
  subtitle: string | null;
  description: string | null;
  category: PlaceDetail['category'];
  country: string;
  province: string | null;
  city: string | null;
  district: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  cover: string | null;
  opening_hours: string | null;
  reservation_required: boolean;
  official_url: string | null;
  contact_phone: string | null;
  status: PlaceStatus;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class PlacesService {
  constructor(private readonly placeRepository: PlaceRepository) {}

  async createPlace(dto: CreatePlaceDto): Promise<PlaceResponse> {
    const place = await this.placeRepository.create({
      placeId: await this.generatePlaceId(),
      name: dto.name,
      category: dto.category,
      ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle || null } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.country !== undefined ? { country: dto.country } : {}),
      ...(dto.province !== undefined ? { province: dto.province || null } : {}),
      ...(dto.city !== undefined ? { city: dto.city || null } : {}),
      ...(dto.district !== undefined ? { district: dto.district || null } : {}),
      ...(dto.address !== undefined ? { address: dto.address || null } : {}),
      ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
      ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
      ...(dto.cover !== undefined ? { cover: dto.cover || null } : {}),
      ...(dto.opening_hours !== undefined ? { openingHours: dto.opening_hours || null } : {}),
      ...(dto.reservation_required !== undefined
        ? { reservationRequired: dto.reservation_required }
        : {}),
      ...(dto.official_url !== undefined ? { officialUrl: dto.official_url || null } : {}),
      ...(dto.contact_phone !== undefined ? { contactPhone: dto.contact_phone || null } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    });

    return this.toResponse(place);
  }

  async listPlaces(query: ListPlacesQueryDto): Promise<PlaceResponse[]> {
    const places = await this.placeRepository.listPublished(query);
    return places.map((place) => this.toResponse(place));
  }

  async getPlace(placeId: string): Promise<PlaceResponse> {
    const place = await this.placeRepository.findPublishedByPlaceId(placeId);
    if (!place) {
      throw new NotFoundException('地点不存在或尚未发布');
    }

    return this.toResponse(place);
  }

  async updatePlace(placeId: string, dto: UpdatePlaceDto): Promise<PlaceResponse> {
    const place = await this.requireActivePlace(placeId);
    const data = {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.subtitle !== undefined ? { subtitle: dto.subtitle || null } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.country !== undefined ? { country: dto.country } : {}),
      ...(dto.province !== undefined ? { province: dto.province || null } : {}),
      ...(dto.city !== undefined ? { city: dto.city || null } : {}),
      ...(dto.district !== undefined ? { district: dto.district || null } : {}),
      ...(dto.address !== undefined ? { address: dto.address || null } : {}),
      ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
      ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
      ...(dto.cover !== undefined ? { cover: dto.cover || null } : {}),
      ...(dto.opening_hours !== undefined ? { openingHours: dto.opening_hours || null } : {}),
      ...(dto.reservation_required !== undefined
        ? { reservationRequired: dto.reservation_required }
        : {}),
      ...(dto.official_url !== undefined ? { officialUrl: dto.official_url || null } : {}),
      ...(dto.contact_phone !== undefined ? { contactPhone: dto.contact_phone || null } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
    };

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }

    const updatedPlace = await this.placeRepository.update(place.id, data);
    return this.toResponse(updatedPlace);
  }

  async requireActivePlace(placeId: string): Promise<PlaceDetail> {
    const place = await this.placeRepository.findActiveByPlaceId(placeId);
    if (!place) {
      throw new NotFoundException('地点不存在或已删除');
    }

    return place;
  }

  private async generatePlaceId(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const placeId = generatePublicId('place');
      if (!(await this.placeRepository.findActiveByPlaceId(placeId))) {
        return placeId;
      }
    }

    throw new ConflictException('地点公开标识生成冲突，请重试');
  }

  private toResponse(place: PlaceDetail): PlaceResponse {
    return {
      place_id: place.placeId,
      name: place.name,
      subtitle: place.subtitle,
      description: place.description,
      category: place.category,
      country: place.country,
      province: place.province,
      city: place.city,
      district: place.district,
      address: place.address,
      latitude: place.latitude,
      longitude: place.longitude,
      cover: place.cover,
      opening_hours: place.openingHours,
      reservation_required: place.reservationRequired,
      official_url: place.officialUrl,
      contact_phone: place.contactPhone,
      status: place.status,
      created_at: place.createdAt,
      updated_at: place.updatedAt,
    };
  }
}
