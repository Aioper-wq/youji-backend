import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateTripDto {
  @ApiProperty({ example: 'task_A1B2C3D4E5F6', description: '已发布任务的公开 task_id' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  @Transform(({ value }: { value: string }) => value.trim())
  task_id!: string;

  @ApiProperty({ format: 'uuid', description: '实际参与探索者的 explorer_id' })
  @IsUUID()
  explorer_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: '家庭行程的 family_id；省略则创建个人行程' })
  @IsOptional()
  @IsUUID()
  family_id?: string;
}
