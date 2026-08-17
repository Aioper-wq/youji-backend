import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';

export enum MediaUrlVariant {
  ORIGINAL = 'original',
  THUMBNAIL = 'thumbnail',
}

export class GetMediaUrlQueryDto {
  @ApiPropertyOptional({
    enum: MediaUrlVariant,
    default: MediaUrlVariant.ORIGINAL,
    description: '默认返回原图；列表展示可请求 thumbnail。',
  })
  @IsOptional()
  @IsEnum(MediaUrlVariant)
  @Transform(({ value }: { value: string }) => value.trim().toLowerCase())
  variant?: MediaUrlVariant;
}
