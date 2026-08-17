import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class ReadConversationDto {
  @ApiProperty({ example: 'message_A1B2C3D4E5F6' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  message_id!: string;
}
