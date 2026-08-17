import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CommunitySourceType, CommunityVisibility } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateCommunityPostDto {
  @ApiProperty({ enum: CommunitySourceType, example: CommunitySourceType.RECORD })
  @IsEnum(CommunitySourceType)
  source_type!: CommunitySourceType;

  @ApiPropertyOptional({ example: 'record_A1B2C3D4E5F6', description: '来源记录公开 record_id' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_record_id?: string;

  @ApiPropertyOptional({ example: 'ticket_A1B2C3D4E5F6', description: '来源票根公开 ticket_id' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_ticket_id?: string;

  @ApiPropertyOptional({
    example: 'ubadge_A1B2C3D4E5F6',
    description: '本人已获得徽章的 user_badge_id',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_badge_id?: string;

  @ApiPropertyOptional({
    example: 'series_A1B2C3D4E5F6',
    description: '来源探索系列公开 series_id',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source_series_id?: string;

  @ApiPropertyOptional({ example: '今天的探索收获' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  @Transform(({ value }: { value: string }) => value.trim())
  title?: string;

  @ApiPropertyOptional({ example: '第一次看见越王勾践剑，印象深刻。' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  @Transform(({ value }: { value: string }) => value.trim())
  content?: string;

  @ApiPropertyOptional({ enum: CommunityVisibility, default: CommunityVisibility.PRIVATE })
  @IsOptional()
  @IsEnum(CommunityVisibility)
  visibility?: CommunityVisibility;
}
