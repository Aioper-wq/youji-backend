import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RequestVerificationCodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  @Transform(({ value }: { value: string }) => value.trim().toLowerCase())
  account!: string;

  @IsIn(['login', 'register', 'reset_password'])
  purpose!: 'login' | 'register' | 'reset_password';
}
