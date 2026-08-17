import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class SendFriendRequestDto {
  @ApiProperty({ example: 'YJ23AEF190B21991E1C', description: '目标用户的公开 user_id' })
  @IsString()
  @MinLength(1)
  @MaxLength(32)
  user_id!: string;
}
