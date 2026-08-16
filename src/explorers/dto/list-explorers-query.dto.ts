import { IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ListExplorersQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: '查询指定家庭的探索者档案' })
  @IsOptional()
  @IsUUID()
  family_id?: string;
}
