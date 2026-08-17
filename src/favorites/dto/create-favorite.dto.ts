import { ApiProperty } from '@nestjs/swagger';
import { FavoriteTargetType } from '@prisma/client';
import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateFavoriteDto {
  @ApiProperty({ enum: FavoriteTargetType, example: FavoriteTargetType.POST })
  @IsEnum(FavoriteTargetType)
  target_type!: FavoriteTargetType;

  @ApiProperty({ example: 'post_A1B2C3D4E5F6', description: '目标的公开 ID' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  target_id!: string;
}
