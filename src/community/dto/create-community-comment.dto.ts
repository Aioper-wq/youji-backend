import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateCommunityCommentDto {
  @ApiProperty({ example: '这次探索很有意义。' })
  @IsString()
  @MaxLength(2000)
  @Transform(({ value }: { value: string }) => value.trim())
  content!: string;

  @ApiPropertyOptional({
    example: 'comment_A1B2C3D4E5F6',
    description: '一级评论公开 comment_id；V1 不支持回复回复',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  parent_comment_id?: string;
}
