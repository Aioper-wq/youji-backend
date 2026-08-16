import { ApiPropertyOptional } from '@nestjs/swagger';
import { TaskType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class ListTasksQueryDto {
  @ApiPropertyOptional({ example: 'MUSEUM' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @ApiPropertyOptional({ enum: TaskType, example: TaskType.PLACE })
  @IsOptional()
  @IsEnum(TaskType)
  task_type?: TaskType;
}
