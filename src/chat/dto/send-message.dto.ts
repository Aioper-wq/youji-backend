import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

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
    example: 'media_A1B2C3D4E5F6',
    description: '仅 IMAGE 消息可提交已完成 CHAT 媒体 ID',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  media_id?: string;
}
