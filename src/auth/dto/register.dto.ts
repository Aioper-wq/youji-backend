import { Transform } from 'class-transformer';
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
  @ValidateIf((dto: RegisterDto) => !dto.email)
  @IsNotEmpty()
  @Matches(/^\+?1\d{10}$/, { message: '手机号格式不正确' })
  @Transform(({ value }: { value: string }) => value.trim())
  phone?: string;

  @ValidateIf((dto: RegisterDto) => !dto.phone)
  @IsNotEmpty()
  @IsEmail({}, { message: '邮箱格式不正确' })
  @MaxLength(254)
  @Transform(({ value }: { value: string }) => value.trim().toLowerCase())
  email?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  nickname?: string;
}
