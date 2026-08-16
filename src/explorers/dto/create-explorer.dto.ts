import { Transform } from 'class-transformer';
import { ExplorerType } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateExplorerDto {
  @ApiProperty({ example: '小鹿' })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  name!: string;

  @ApiProperty({ enum: ExplorerType, example: ExplorerType.PERSONAL })
  @IsEnum(ExplorerType)
  type!: ExplorerType;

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

  @ApiPropertyOptional({ format: 'uuid', description: '归属家庭；省略则为个人档案' })
  @IsOptional()
  @IsUUID()
  family_id?: string;
}
