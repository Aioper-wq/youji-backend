import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PlaceCategory, PlaceStatus } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreatePlaceDto {
  @ApiProperty({ example: '湖北省博物馆' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  @Transform(({ value }: { value: string }) => value.trim())
  name!: string;

  @ApiProperty({ enum: PlaceCategory, example: PlaceCategory.MUSEUM })
  @IsEnum(PlaceCategory)
  category!: PlaceCategory;

  @ApiPropertyOptional({ example: '编钟与楚文化的探索起点' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }: { value: string }) => value.trim())
  subtitle?: string;

  @ApiPropertyOptional({ example: '湖北省重点博物馆。' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '中国', default: '中国' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) => value.trim())
  country?: string;

  @ApiPropertyOptional({ example: '湖北省' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) => value.trim())
  province?: string;

  @ApiPropertyOptional({ example: '武汉市' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) => value.trim())
  city?: string;

  @ApiPropertyOptional({ example: '武昌区' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: string }) => value.trim())
  district?: string;

  @ApiPropertyOptional({ example: '东湖路160号' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }: { value: string }) => value.trim())
  address?: string;

  @ApiPropertyOptional({ example: 30.5497, description: '纬度，允许为空' })
  @IsOptional()
  @Type(() => Number)
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional({ example: 114.365, description: '经度，允许为空' })
  @IsOptional()
  @Type(() => Number)
  @IsLongitude()
  longitude?: number;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/places/hubei-museum.jpg' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(2048)
  cover?: string;

  @ApiPropertyOptional({ example: '周二至周日 09:00-17:00' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Transform(({ value }: { value: string }) => value.trim())
  opening_hours?: string;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  reservation_required?: boolean;

  @ApiPropertyOptional({ example: 'https://www.hbww.org.cn/' })
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(2048)
  official_url?: string;

  @ApiPropertyOptional({ example: '027-86794127' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  contact_phone?: string;

  @ApiPropertyOptional({
    enum: PlaceStatus,
    example: PlaceStatus.DRAFT,
    default: PlaceStatus.DRAFT,
  })
  @IsOptional()
  @IsEnum(PlaceStatus)
  status?: PlaceStatus;
}
