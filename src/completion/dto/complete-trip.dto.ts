import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class CompleteTripAnswerDto {
  @ApiProperty({ format: 'uuid', description: 'TaskQuestion 内部 UUID' })
  @IsUUID()
  task_question_id!: string;

  @ApiPropertyOptional({ example: '我最喜欢越王勾践剑的纹饰。', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  answer_text?: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    example: { value: 'A' },
    nullable: true,
  })
  @IsOptional()
  @IsObject()
  answer_json?: Record<string, unknown>;
}

export class CompleteTripNoteDto {
  @ApiProperty({ example: '和家人一起观察编钟，孩子提出了很多问题。' })
  @IsString()
  @MaxLength(4000)
  content!: string;
}

export class CompleteTripDto {
  @ApiPropertyOptional({ example: '湖北省博物馆的青铜之旅' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @ApiPropertyOptional({ example: '第一次近距离观察编钟，收获很多。', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;

  @ApiPropertyOptional({
    type: [CompleteTripAnswerDto],
    description: '题目答案；必答题必须提交非空答案',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompleteTripAnswerDto)
  answers?: CompleteTripAnswerDto[];

  @ApiPropertyOptional({ type: [CompleteTripNoteDto], description: '完成时写入的个人或家庭手记' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompleteTripNoteDto)
  notes?: CompleteTripNoteDto[];
}
