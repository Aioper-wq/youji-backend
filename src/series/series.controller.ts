import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { CreateSeriesDto } from './dto/create-series.dto';
import { ListSeriesQueryDto } from './dto/list-series-query.dto';
import { UpdateSeriesDto } from './dto/update-series.dto';
import { SeriesService, type SeriesResponse } from './series.service';

@ApiTags('ExplorationSeries 探索系列')
@Controller('series')
export class SeriesController {
  constructor(private readonly seriesService: SeriesService) {}

  @Get()
  @ApiOperation({ summary: '浏览已发布的探索系列' })
  listSeries(@Query() query: ListSeriesQueryDto): Promise<SeriesResponse[]> {
    return this.seriesService.listSeries(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '查看已发布的探索系列定义' })
  @ApiParam({ name: 'id', example: 'series_A1B2C3D4E5F6', description: '系列公开 series_id' })
  getSeries(@Param('id') seriesId: string): Promise<SeriesResponse> {
    return this.seriesService.getSeries(seriesId);
  }

  @Post()
  @UseGuards(AccessTokenGuard, AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '创建探索系列定义（仅系统管理员）' })
  createSeries(@Body() dto: CreateSeriesDto): Promise<SeriesResponse> {
    return this.seriesService.createSeries(dto);
  }

  @Patch(':id')
  @UseGuards(AccessTokenGuard, AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '修改探索系列定义（仅系统管理员）' })
  @ApiParam({ name: 'id', example: 'series_A1B2C3D4E5F6', description: '系列公开 series_id' })
  updateSeries(
    @Param('id') seriesId: string,
    @Body() dto: UpdateSeriesDto,
  ): Promise<SeriesResponse> {
    return this.seriesService.updateSeries(seriesId, dto);
  }
}
