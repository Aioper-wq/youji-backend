import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MediaPurpose } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateUploadIntentDto {
  @ApiProperty({ enum: MediaPurpose, example: MediaPurpose.RECORD })
  @IsEnum(MediaPurpose)
  purpose!: MediaPurpose;

  @ApiPropertyOptional({
    example: 'record_A1B2C3D4E5F6',
    description: 'RECORD 使用 record_id；CHAT 使用 conversation_id；AVATAR 不需要。',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  target_id?: string;

  @ApiProperty({
    example: 'museum-photo.jpg',
    description: '仅作审计记录，不参与 object_key 生成。',
  })
  @IsString()
  @MaxLength(255)
  @Transform(({ value }: { value: string }) => value.trim())
  filename!: string;

  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  @MaxLength(255)
  @Transform(({ value }: { value: string }) => value.trim().toLowerCase())
  mime_type!: string;

  @ApiProperty({ example: 1048576, minimum: 1, maximum: 20971520 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100 * 1024 * 1024)
  size!: number;
}

export class AttachRecordMediaDto {
  @ApiPropertyOptional({ example: 0, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort?: number;
}
