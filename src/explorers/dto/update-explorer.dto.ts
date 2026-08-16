import { Transform } from 'class-transformer';
import { ExplorerType } from '@prisma/client';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateExplorerDto {
  @ApiPropertyOptional({ example: '小鹿' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  name?: string;

  @ApiPropertyOptional({ enum: ExplorerType, example: ExplorerType.PERSONAL })
  @IsOptional()
  @IsEnum(ExplorerType)
  type?: ExplorerType;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/explorer.png' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Transform(({ value }: { value: string }) => value.trim())
  avatar?: string;

  @ApiPropertyOptional({ example: '2018-05-01' })
  @IsOptional()
  @IsDateString()
  birthday?: string;
}
