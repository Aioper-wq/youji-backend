import { Transform, Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListMessagesQueryDto {
  @ApiPropertyOptional({
    example: 'message_A1B2C3D4E5F6',
    description: '上一页最后一条 message_id',
  })
  @IsOptional()
  @IsString()
  @Transform(({ value }: { value: string }) => value.trim())
  cursor?: string;

  @ApiPropertyOptional({ example: 30, default: 30, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
