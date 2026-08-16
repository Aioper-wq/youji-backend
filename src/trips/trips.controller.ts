import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { RequestWithContext } from '../common/interfaces/request-with-context.interface';
import { CreateTripDto } from './dto/create-trip.dto';
import { ListTripsQueryDto } from './dto/list-trips-query.dto';
import { PlanTripDto } from './dto/plan-trip.dto';
import { PostponeTripDto } from './dto/postpone-trip.dto';
import { CompleteTripDto } from '../completion/dto/complete-trip.dto';
import { TripsService, type TripResponse } from './trips.service';
import type { CompletionResponse } from '../completion/completion.service';

@UseGuards(AccessTokenGuard)
@ApiTags('TripTask 行程任务')
@ApiBearerAuth()
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Post()
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: '同一用户重复提交同一键时返回首次创建的行程',
  })
  @ApiOperation({ summary: '将已发布任务加入行程，初始状态为 PLANNING' })
  createTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTripDto,
    @Req() request: RequestWithContext,
  ): Promise<TripResponse> {
    const header = request.headers['idempotency-key'];
    const idempotencyKey = Array.isArray(header) ? header[0] : header;
    return this.tripsService.createTrip(user.id, dto, idempotencyKey);
  }

  @Get()
  @ApiOperation({ summary: '查询当前用户可访问的个人与家庭行程' })
  listTrips(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListTripsQueryDto,
  ): Promise<TripResponse[]> {
    return this.tripsService.listTrips(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: '查询行程与状态变化事件' })
  @ApiParam({ name: 'id', example: 'trip_A1B2C3D4E5F6', description: '行程公开 trip_task_id' })
  getTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') tripTaskId: string,
  ): Promise<TripResponse> {
    return this.tripsService.getTrip(user.id, tripTaskId);
  }

  @Patch(':id/plan')
  @ApiOperation({ summary: '设置出行日期：PLANNING → PLANNED' })
  @ApiParam({ name: 'id', example: 'trip_A1B2C3D4E5F6', description: '行程公开 trip_task_id' })
  planTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') tripTaskId: string,
    @Body() dto: PlanTripDto,
  ): Promise<TripResponse> {
    return this.tripsService.planTrip(user.id, tripTaskId, dto);
  }

  @Post(':id/postpone')
  @ApiOperation({ summary: '修改计划日期：PLANNED → PLANNED' })
  @ApiParam({ name: 'id', example: 'trip_A1B2C3D4E5F6', description: '行程公开 trip_task_id' })
  postponeTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') tripTaskId: string,
    @Body() dto: PostponeTripDto,
  ): Promise<TripResponse> {
    return this.tripsService.postponeTrip(user.id, tripTaskId, dto);
  }

  @Post(':id/start')
  @ApiOperation({ summary: '开始探索：PLANNED → IN_PROGRESS' })
  @ApiParam({ name: 'id', example: 'trip_A1B2C3D4E5F6', description: '行程公开 trip_task_id' })
  startTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') tripTaskId: string,
  ): Promise<TripResponse> {
    return this.tripsService.startTrip(user.id, tripTaskId);
  }

  @Post(':id/complete')
  @ApiOperation({ summary: '完成探索：事务创建记录、票根、进度与徽章，再转为 COMPLETED' })
  @ApiParam({ name: 'id', example: 'trip_A1B2C3D4E5F6', description: '行程公开 trip_task_id' })
  completeTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') tripTaskId: string,
    @Body() dto: CompleteTripDto,
  ): Promise<CompletionResponse> {
    return this.tripsService.completeTrip(user.id, tripTaskId, dto);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: '取消行程：PLANNING 或 PLANNED → CANCELLED' })
  @ApiParam({ name: 'id', example: 'trip_A1B2C3D4E5F6', description: '行程公开 trip_task_id' })
  cancelTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') tripTaskId: string,
  ): Promise<TripResponse> {
    return this.tripsService.cancelTrip(user.id, tripTaskId);
  }
}
