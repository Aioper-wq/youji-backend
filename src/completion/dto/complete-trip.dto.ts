import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RecordMediaType } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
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

export class CompleteTripMediaDto {
  @ApiProperty({ enum: RecordMediaType, example: RecordMediaType.IMAGE })
  @IsEnum(RecordMediaType)
  media_type!: RecordMediaType;

  @ApiProperty({
    example: 'records/2026/08/record-image-01.jpg',
    description: 'COS 兼容 object_key，不接受本机路径或 URL',
  })
  @IsString()
  @MaxLength(1024)
  object_key!: string;

  @ApiPropertyOptional({ example: 'records/2026/08/record-image-01-thumb.jpg', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  thumbnail_key?: string;

  @ApiPropertyOptional({ example: 1920, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  width?: number;

  @ApiPropertyOptional({ example: 1080, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  height?: number;

  @ApiPropertyOptional({ example: 245760, minimum: 0, description: '媒体字节数元数据' })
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

  @ApiPropertyOptional({ type: [CompleteTripMediaDto], description: '仅保存 COS 兼容媒体元数据' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CompleteTripMediaDto)
  media?: CompleteTripMediaDto[];
}
