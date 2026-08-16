import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'https://cdn.example.com/avatar.png' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Transform(({ value }: { value: string }) => value.trim())
  avatar?: string;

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
