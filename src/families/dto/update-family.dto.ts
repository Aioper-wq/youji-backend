import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateFamilyDto {
  @ApiPropertyOptional({ example: '小鹿探索小队' })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(({ value }: { value: string }) => value.trim())
  name?: string;

  @ApiPropertyOptional({ example: 'https://cdn.example.com/family-cover.png' })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Transform(({ value }: { value: string }) => value.trim())
  avatar?: string;
}
