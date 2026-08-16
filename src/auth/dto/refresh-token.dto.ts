import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RefreshTokenDto {
  @ApiProperty({ description: '登录接口返回的 Refresh Token' })
  @IsString()
  @IsNotEmpty()
  refresh_token!: string;
}
