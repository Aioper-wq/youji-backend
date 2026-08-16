import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class PlanTripDto {
  @ApiProperty({ example: '2026-09-01', description: '计划探索日期' })
  @IsDateString()
  planned_date!: string;
}
