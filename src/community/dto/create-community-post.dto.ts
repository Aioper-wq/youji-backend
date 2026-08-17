import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CommunitySourceType, CommunityVisibility, RecordMediaType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateCommunityMediaDto {
  @ApiProperty({ enum: RecordMediaType, example: RecordMediaType.IMAGE })
  @IsEnum(RecordMediaType)
  media_type!: RecordMediaType;

  @ApiProperty({
    example: 'community/direct/photo-01.jpg',
    description: 'COS 兼容 object_key，不接受本机路径或 URL',
  })
  @IsString()
  @MaxLength(1024)
  object_key!: string;

  @ApiPropertyOptional({ example: 'community/direct/photo-01-thumb.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  thumbnail_key?: string;

  @ApiPropertyOptional({ example: 1200, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  width?: number;

  @ApiPropertyOptional({ example: 800, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  height?: number;

  @ApiPropertyOptional({ example: 10240, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  size?: number;

  @ApiPropertyOptional({ example: 'image/jpeg' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  mime_type?: string;

  @ApiProperty({ example: 0, minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort!: number;
}

export class CreateCommunityPostDto {
  @ApiProperty({ enum: CommunitySourceType, example: CommunitySourceType.RECORD })
  @IsEnum(CommunitySourceType)
  source_type!: CommunitySourceType;

  @ApiPropertyOptional({ example: 'record_A1B2C3D4E5F6', description: '来源记录公开 record_id' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_record_id?: string;

  @ApiPropertyOptional({ example: 'ticket_A1B2C3D4E5F6', description: '来源票根公开 ticket_id' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_ticket_id?: string;

  @ApiPropertyOptional({
    example: 'ubadge_A1B2C3D4E5F6',
    description: '本人已获得徽章的 user_badge_id',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_badge_id?: string;

  @ApiPropertyOptional({
    example: 'series_A1B2C3D4E5F6',
    description: '来源探索系列公开 series_id',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_series_id?: string;

  @ApiPropertyOptional({ example: '今天的探索收获' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Transform(({ value }: { value: string }) => value.trim())
  title?: string;

  @ApiPropertyOptional({ example: '第一次看见越王勾践剑，印象深刻。' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  @Transform(({ value }: { value: string }) => value.trim())
  content?: string;

  @ApiPropertyOptional({ enum: CommunityVisibility, default: CommunityVisibility.PRIVATE })
  @IsOptional()
  @IsEnum(CommunityVisibility)
  visibility?: CommunityVisibility;

  @ApiPropertyOptional({
    type: [CreateCommunityMediaDto],
    description: '仅 DIRECT 帖子可提交的独立媒体元数据',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateCommunityMediaDto)
  media?: CreateCommunityMediaDto[];
}
