import { ApiPropertyOptional } from '@nestjs/swagger';
import { TripTaskStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export class ListTripsQueryDto {
  @ApiPropertyOptional({ enum: TripTaskStatus, example: TripTaskStatus.PLANNED })
  @IsOptional()
  @IsEnum(TripTaskStatus)
  status?: TripTaskStatus;

  @ApiPropertyOptional({ format: 'uuid', description: '仅查询指定家庭的行程' })
  @IsOptional()
  @IsUUID()
  family_id?: string;
}
