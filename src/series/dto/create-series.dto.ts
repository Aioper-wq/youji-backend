import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExplorationSeriesRuleType, ExplorationSeriesStatus } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { CreateSeriesItemDto } from './create-series-item.dto';

export class CreateSeriesDto {
  @ApiProperty({ example: '走遍博物馆' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  @Transform(({ value }: { value: string }) => value.trim())
  name!: string;

  @ApiProperty({
    enum: ExplorationSeriesRuleType,
    example: ExplorationSeriesRuleType.UNIQUE_PLACE_COUNT,
  })
  @IsEnum(ExplorationSeriesRuleType)
  rule_type!: ExplorationSeriesRuleType;

  @ApiPropertyOptional({ example: '收集十座博物馆的探索经历' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }: { value: string }) => value.trim())
  subtitle?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/series/museums.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  cover?: string;

  @ApiPropertyOptional({ example: '一个长期的博物馆探索系列。' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'MUSEUM' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim().toUpperCase())
  category?: string;

  @ApiPropertyOptional({ example: 10, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  target_count?: number;

  @ApiPropertyOptional({
    enum: ExplorationSeriesStatus,
    example: ExplorationSeriesStatus.DRAFT,
    default: ExplorationSeriesStatus.DRAFT,
  })
  @IsOptional()
  @IsEnum(ExplorationSeriesStatus)
  status?: ExplorationSeriesStatus;

  @ApiPropertyOptional({ type: [CreateSeriesItemDto], description: '系列的地点或任务定义项' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateSeriesItemDto)
  items?: CreateSeriesItemDto[];
}
