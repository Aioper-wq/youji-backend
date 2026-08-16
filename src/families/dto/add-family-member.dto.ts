import { Transform } from 'class-transformer';
import { FamilyRole } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Matches, MaxLength } from 'class-validator';

export class AddFamilyMemberDto {
  @ApiProperty({ example: 'YJ23AEF190B21991E1C', description: '待添加用户的公开 user_id' })
  @IsString()
  @MaxLength(32)
  @Matches(/^YJ[A-F0-9]{18}$/, { message: 'user_id 格式不正确' })
  @Transform(({ value }: { value: string }) => value.trim().toUpperCase())
  user_id!: string;

  @ApiProperty({
    enum: [FamilyRole.ADMIN, FamilyRole.MEMBER, FamilyRole.CHILD],
    example: FamilyRole.MEMBER,
  })
  @IsEnum(FamilyRole)
  role!: FamilyRole;
}
