import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListCommunityPostsQueryDto {
  @ApiPropertyOptional({ example: 'post_A1B2C3D4E5F6', description: '上一页最后一条 post_id' })
  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: string }) => value.trim())
  cursor?: string;

  @ApiPropertyOptional({ example: 20, default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
