import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AddFamilyMemberDto } from './dto/add-family-member.dto';
import { CreateFamilyDto } from './dto/create-family.dto';
import { UpdateFamilyDto } from './dto/update-family.dto';
import { FamiliesService, type FamilyResponse } from './families.service';

@UseGuards(AccessTokenGuard)
@ApiTags('Family 家庭与同行关系')
@ApiBearerAuth()
@Controller('families')
export class FamiliesController {
  constructor(private readonly familiesService: FamiliesService) {}

  @Post()
  @ApiOperation({ summary: '创建家庭，并将当前用户设为 owner' })
  createFamily(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateFamilyDto,
  ): Promise<FamilyResponse> {
    return this.familiesService.createFamily(user.id, dto);
  }

  @Get('current')
  @ApiOperation({ summary: '查询当前家庭及成员' })
  getCurrentFamily(@CurrentUser() user: AuthenticatedUser): Promise<FamilyResponse> {
    return this.familiesService.getCurrentFamily(user.id);
  }

  @Patch('current')
  @ApiOperation({ summary: '修改当前家庭资料（仅 owner）' })
  updateCurrentFamily(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateFamilyDto,
  ): Promise<FamilyResponse> {
    return this.familiesService.updateCurrentFamily(user.id, dto);
  }

  @Post('current/members')
  @ApiOperation({ summary: '添加当前家庭成员（owner/admin）' })
  addMember(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AddFamilyMemberDto,
  ): Promise<FamilyResponse> {
    return this.familiesService.addMemberToCurrentFamily(user.id, dto);
  }
}
