import { Type } from 'class-transformer';
import { IsObject, IsString, MaxLength, MinLength, ValidateNested } from 'class-validator';

import { ReadConversationDto } from './read-conversation.dto';
import { SendMessageDto } from './send-message.dto';

export class SocketConversationDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  conversation_id!: string;
}

export class SocketSendMessageDto extends SocketConversationDto {
  @IsObject()
  @ValidateNested()
  @Type(() => SendMessageDto)
  message!: SendMessageDto;
}

export class SocketReadConversationDto extends SocketConversationDto {
  @IsObject()
  @ValidateNested()
  @Type(() => ReadConversationDto)
  read!: ReadConversationDto;
}
