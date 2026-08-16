import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class GetSeriesProgressQueryDto {
  @ApiProperty({ format: 'uuid', description: '要查询的具体探索者档案' })
  @IsUUID()
  explorer_id!: string;
}
