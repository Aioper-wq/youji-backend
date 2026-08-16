import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ListTicketsQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: '按探索者档案筛选' })
  @IsOptional()
  @IsUUID()
  explorer_id?: string;

  @ApiPropertyOptional({ example: 'MUSEUM', description: '按票根分类筛选' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim().toUpperCase())
  category?: string;

  @ApiPropertyOptional({ example: 'series_A1B2C3D4E5F6', description: '按关联探索系列筛选' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  series_id?: string;

  @ApiPropertyOptional({ example: '2026-08-16', description: '按完成日期筛选' })
  @IsOptional()
  @IsDateString()
  date?: string;
}
