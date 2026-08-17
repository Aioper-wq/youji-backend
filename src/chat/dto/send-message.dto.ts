import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageType } from '@prisma/client';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SendImageMessageDto {
  @ApiProperty({ example: 'chat/images/example.jpg', description: '安全的 COS 兼容 object_key' })
  @IsString()
  @MaxLength(1024)
  object_key!: string;

  @ApiPropertyOptional({ example: 'chat/images/example-thumb.jpg' })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  thumbnail_key?: string;

  @ApiPropertyOptional({ example: 1200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  width?: number;

  @ApiPropertyOptional({ example: 800 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  height?: number;

  @ApiPropertyOptional({ example: 10240 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  size?: number;

  @ApiPropertyOptional({ example: 'image/jpeg' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  mime_type?: string;
}

export class SendMessageDto {
  @ApiProperty({ enum: MessageType, description: '客户端不能发送 SYSTEM' })
  @IsEnum(MessageType)
  type!: MessageType;

  @ApiPropertyOptional({
    example: '今天的探索很有意思。',
    description: 'TEXT 类型必填；按纯文本处理，拒绝 HTML 标签',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Transform(({ value }: { value: string }) => value.trim())
  content?: string;

  @ApiPropertyOptional({ example: 'record_A1B2C3D4E5F6', description: '卡片消息目标公开 ID' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  target_id?: string;

  @ApiPropertyOptional({ example: 'message_A1B2C3D4E5F6', description: '可选的同会话回复目标' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  reply_to_message_id?: string;

  @ApiPropertyOptional({
    type: SendImageMessageDto,
    description: '仅 IMAGE 消息可提交；不上传真实文件',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => SendImageMessageDto)
  image?: SendImageMessageDto;
}
