import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateSeriesItemDto {
  @ApiPropertyOptional({ example: 'place_A1B2C3D4E5F6', description: '关联地点公开 place_id' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  place_id?: string;

  @ApiPropertyOptional({ example: 'task_A1B2C3D4E5F6', description: '关联任务公开 task_id' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  task_id?: string;

  @ApiProperty({ example: 1, minimum: 0 })
  @IsInt()
  @Min(0)
  sort!: number;

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  required?: boolean;
}
