import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskDifficulty, TaskStatus, TaskType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { CreateTaskQuestionDto } from './create-task-question.dto';

export class CreateTaskDto {
  @ApiProperty({ example: '湖北省博物馆编钟探索' })
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  @Transform(({ value }: { value: string }) => value.trim())
  title!: string;

  @ApiProperty({ example: 'MUSEUM' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim().toUpperCase())
  category!: string;

  @ApiProperty({ enum: TaskType, example: TaskType.PLACE })
  @IsEnum(TaskType)
  task_type!: TaskType;

  @ApiPropertyOptional({ example: '用一小时认识楚文化' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }: { value: string }) => value.trim())
  subtitle?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/tasks/hubei-museum.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  cover?: string;

  @ApiPropertyOptional({ example: '围绕编钟、青铜器和楚文化设计的探索任务。' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({
    enum: TaskDifficulty,
    example: TaskDifficulty.EASY,
    default: TaskDifficulty.EASY,
  })
  @IsOptional()
  @IsEnum(TaskDifficulty)
  difficulty?: TaskDifficulty;

  @ApiPropertyOptional({ example: 6, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  age_min?: number;

  @ApiPropertyOptional({ example: 60, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(120)
  age_max?: number;

  @ApiPropertyOptional({ example: 90, description: '预计时长，单位分钟', minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  estimated_duration?: number;

  @ApiPropertyOptional({ example: 'place_A1B2C3D4E5F6', description: '关联地点公开 place_id' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Transform(({ value }: { value: string }) => value.trim())
  place_id?: string;

  @ApiPropertyOptional({ example: ['舒适的鞋子', '饮用水'], type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  equipment_list?: string[];

  @ApiPropertyOptional({ example: '建议提前在官方平台预约。' })
  @IsOptional()
  @IsString()
  reservation_info?: string;

  @ApiPropertyOptional({ enum: TaskStatus, example: TaskStatus.DRAFT, default: TaskStatus.DRAFT })
  @IsOptional()
  @IsEnum(TaskStatus)
  status?: TaskStatus;

  @ApiPropertyOptional({
    type: [CreateTaskQuestionDto],
    description: '任务问题独立持久化到 task_questions',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTaskQuestionDto)
  questions?: CreateTaskQuestionDto[];
}
