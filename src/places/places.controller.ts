import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { AdminGuard } from '../common/guards/admin.guard';
import { CreatePlaceDto } from './dto/create-place.dto';
import { ListPlacesQueryDto } from './dto/list-places-query.dto';
import { UpdatePlaceDto } from './dto/update-place.dto';
import { PlacesService, type PlaceResponse } from './places.service';

@ApiTags('Place 探索地点')
@Controller('places')
export class PlacesController {
  constructor(private readonly placesService: PlacesService) {}

  @Get()
  @ApiOperation({ summary: '浏览已发布的探索地点' })
  listPlaces(@Query() query: ListPlacesQueryDto): Promise<PlaceResponse[]> {
    return this.placesService.listPlaces(query);
  }

  @Get(':id')
  @ApiOperation({ summary: '查看已发布的探索地点详情' })
  @ApiParam({ name: 'id', example: 'place_A1B2C3D4E5F6', description: '地点公开 place_id' })
  getPlace(@Param('id') placeId: string): Promise<PlaceResponse> {
    return this.placesService.getPlace(placeId);
  }

  @Post()
  @UseGuards(AccessTokenGuard, AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '创建官方探索地点（仅系统管理员）' })
  createPlace(@Body() dto: CreatePlaceDto): Promise<PlaceResponse> {
    return this.placesService.createPlace(dto);
  }

  @Patch(':id')
  @UseGuards(AccessTokenGuard, AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '修改官方探索地点（仅系统管理员）' })
  @ApiParam({ name: 'id', example: 'place_A1B2C3D4E5F6', description: '地点公开 place_id' })
  updatePlace(@Param('id') placeId: string, @Body() dto: UpdatePlaceDto): Promise<PlaceResponse> {
    return this.placesService.updatePlace(placeId, dto);
  }
}
