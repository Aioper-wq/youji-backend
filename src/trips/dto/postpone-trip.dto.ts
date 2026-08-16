import { ApiProperty } from '@nestjs/swagger';
import { IsDateString } from 'class-validator';

export class PostponeTripDto {
  @ApiProperty({ example: '2026-09-08', description: '延期后的探索日期' })
  @IsDateString()
  planned_date!: string;
}
