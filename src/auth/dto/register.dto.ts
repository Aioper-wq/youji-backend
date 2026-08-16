import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export class RegisterDto {
  @ApiPropertyOptional({ example: '13800138000', description: '手机号；与 email 至少提供一个' })
  @ValidateIf((dto: RegisterDto) => !dto.email)
  @IsNotEmpty()
  @Matches(/^\+?1\d{10}$/, { message: '手机号格式不正确' })
  @Transform(({ value }: { value: string }) => value.trim())
  phone?: string;

  @ApiPropertyOptional({
    example: 'explorer@example.com',
    description: '邮箱；与 phone 至少提供一个',
  })
  @ValidateIf((dto: RegisterDto) => !dto.phone)
  @IsNotEmpty()
  @IsEmail({}, { message: '邮箱格式不正确' })
  @MaxLength(254)
  @Transform(({ value }: { value: string }) => value.trim().toLowerCase())
  email?: string;

  @ApiProperty({ example: 'A-secure-password-2026', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional({ example: '小鹿' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  nickname?: string;
}
