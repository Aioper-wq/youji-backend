import { Controller, Get, Param, Patch, Query, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ListRecordsQueryDto } from './dto/list-records-query.dto';
import { UpdateRecordDto } from './dto/update-record.dto';
import { RecordsService, type RecordResponse } from './records.service';

@UseGuards(AccessTokenGuard)
@ApiTags('Record 探索记录')
@ApiBearerAuth()
@Controller('records')
export class RecordsController {
  constructor(private readonly recordsService: RecordsService) {}

  @Get()
  @ApiOperation({ summary: '查询当前用户可访问的私有探索记录' })
  listRecords(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRecordsQueryDto,
  ): Promise<RecordResponse[]> {
    return this.recordsService.listRecords(user.id, query);
  }

  @Get(':id')
  @ApiOperation({ summary: '查询私有探索记录及其完成时快照' })
  @ApiParam({ name: 'id', example: 'record_A1B2C3D4E5F6', description: '记录公开 record_id' })
  getRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') recordId: string,
  ): Promise<RecordResponse> {
    return this.recordsService.getRecord(user.id, recordId);
  }

  @Patch(':id')
  @ApiOperation({ summary: '修改记录标题或摘要，不修改完成时题目与答案快照' })
  @ApiParam({ name: 'id', example: 'record_A1B2C3D4E5F6', description: '记录公开 record_id' })
  updateRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') recordId: string,
    @Body() dto: UpdateRecordDto,
  ): Promise<RecordResponse> {
    return this.recordsService.updateRecord(user.id, recordId, dto);
  }
}
