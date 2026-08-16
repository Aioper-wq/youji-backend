import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ListSeriesQueryDto {
  @ApiPropertyOptional({ example: 'MUSEUM' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;
}
