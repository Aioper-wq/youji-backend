import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { CommunityVisibility } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateCommunityPostDto {
  @ApiPropertyOptional({ example: '更新后的社区标题' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Transform(({ value }: { value: string }) => value.trim())
  title?: string;

  @ApiPropertyOptional({ example: '更新后的分享内容；留空字符串会清空社区正文。' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  @Transform(({ value }: { value: string }) => value.trim())
  content?: string;

  @ApiPropertyOptional({ enum: CommunityVisibility })
  @IsOptional()
  @IsEnum(CommunityVisibility)
  visibility?: CommunityVisibility;
}
