import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: '13800138000', description: '手机号或邮箱' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  @Transform(({ value }: { value: string }) => value.trim().toLowerCase())
  account!: string;

  @ApiProperty({ example: 'A-secure-password-2026' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}
