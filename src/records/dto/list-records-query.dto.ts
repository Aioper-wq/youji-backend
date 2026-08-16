import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class ListRecordsQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: '按探索者档案筛选' })
  @IsOptional()
  @IsUUID()
  explorer_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: '按家庭筛选' })
  @IsOptional()
  @IsUUID()
  family_id?: string;

  @ApiPropertyOptional({ example: '2026-08-01', description: '完成日期起始，含当天' })
  @IsOptional()
  @IsDateString()
  @Type(() => String)
  date_from?: string;

  @ApiPropertyOptional({ example: '2026-08-31', description: '完成日期结束，含当天' })
  @IsOptional()
  @IsDateString()
  @Type(() => String)
  date_to?: string;
}
