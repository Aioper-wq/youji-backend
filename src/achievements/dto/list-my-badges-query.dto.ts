import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class ListMyBadgesQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: '仅查询指定探索者的徽章' })
  @IsOptional()
  @IsUUID()
  explorer_id?: string;
}
