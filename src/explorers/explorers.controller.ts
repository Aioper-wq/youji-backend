import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CreateExplorerDto } from './dto/create-explorer.dto';
import { ListExplorersQueryDto } from './dto/list-explorers-query.dto';
import { UpdateExplorerDto } from './dto/update-explorer.dto';
import { ExplorersService, type ExplorerResponse } from './explorers.service';

@UseGuards(AccessTokenGuard)
@ApiTags('Explorer 探索者档案')
@ApiBearerAuth()
@Controller('explorers')
export class ExplorersController {
  constructor(private readonly explorersService: ExplorersService) {}

  @Post()
  @ApiOperation({ summary: '创建实际参与探索者档案' })
  createExplorer(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateExplorerDto,
  ): Promise<ExplorerResponse> {
    return this.explorersService.createExplorer(user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: '查询本人或指定家庭的探索者档案' })
  listExplorers(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListExplorersQueryDto,
  ): Promise<ExplorerResponse[]> {
    return this.explorersService.listExplorers(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: '查询单个探索者档案' })
  getExplorer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) explorerId: string,
  ): Promise<ExplorerResponse> {
    return this.explorersService.getExplorer(user.id, explorerId);
  }

  @Patch(':id')
  @ApiOperation({ summary: '修改探索者档案' })
  updateExplorer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) explorerId: string,
    @Body() dto: UpdateExplorerDto,
  ): Promise<ExplorerResponse> {
    return this.explorersService.updateExplorer(user.id, explorerId, dto);
  }
}
