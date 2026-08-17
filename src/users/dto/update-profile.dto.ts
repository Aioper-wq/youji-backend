import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({
    example: 'media_A1B2C3D4E5F6',
    description: '已完成的本人 AVATAR 媒体 ID',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Transform(({ value }: { value: string }) => value.trim())
  avatar_media_id?: string;

  @ApiPropertyOptional({ example: '小鹿' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  nickname?: string;

  @ApiPropertyOptional({ example: '探索世界，记录每一步' })
  @IsOptional()
  @IsString()
  @MaxLength(280)
  @Transform(({ value }: { value: string }) => value.trim())
  signature?: string;
}
