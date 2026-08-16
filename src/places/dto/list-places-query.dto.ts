import { ApiPropertyOptional } from '@nestjs/swagger';
import { PlaceCategory } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class ListPlacesQueryDto {
  @ApiPropertyOptional({ enum: PlaceCategory, example: PlaceCategory.MUSEUM })
  @IsOptional()
  @IsEnum(PlaceCategory)
  category?: PlaceCategory;

  @ApiPropertyOptional({ example: '武汉市' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;
}
