import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  @Transform(({ value }: { value: string }) => value.trim())
  avatar?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  nickname?: string;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  @Transform(({ value }: { value: string }) => value.trim())
  signature?: string;
}
