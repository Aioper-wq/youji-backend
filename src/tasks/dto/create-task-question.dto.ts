import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TaskQuestionType } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateTaskQuestionDto {
  @ApiProperty({ example: '你在展厅里最想了解哪件文物？' })
  @IsString()
  @MaxLength(500)
  question!: string;

  @ApiPropertyOptional({ example: '可引导探索者进行观察与记录。' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ enum: TaskQuestionType, example: TaskQuestionType.TEXT })
  @IsEnum(TaskQuestionType)
  question_type!: TaskQuestionType;

  @ApiProperty({ example: 1, minimum: 0 })
  @IsInt()
  @Min(0)
  sort!: number;

  @ApiPropertyOptional({ example: true, default: false })
  @IsOptional()
  @IsBoolean()
  required?: boolean;
}
