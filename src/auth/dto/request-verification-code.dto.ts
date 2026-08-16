import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RequestVerificationCodeDto {
  @ApiProperty({ example: '13800138000', description: '手机号或邮箱' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  @Transform(({ value }: { value: string }) => value.trim().toLowerCase())
  account!: string;

  @ApiProperty({ enum: ['login', 'register', 'reset_password'], example: 'login' })
  @IsIn(['login', 'register', 'reset_password'])
  purpose!: 'login' | 'register' | 'reset_password';
}
