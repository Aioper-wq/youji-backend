import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { ListRecordsQueryDto } from './dto/list-records-query.dto';
import { UpdateRecordDto } from './dto/update-record.dto';
import { AttachRecordMediaDto } from '../media/dto/create-upload-intent.dto';
import { MediaService } from '../media/media.service';
import { RecordsService, type RecordResponse } from './records.service';

@UseGuards(AccessTokenGuard)
@ApiTags('Record 探索记录')
@ApiBearerAuth()
@Controller('records')
export class RecordsController {
  constructor(
    private readonly recordsService: RecordsService,
    private readonly mediaService: MediaService,
  ) {}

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

  @Get(':id/media')
  @ApiOperation({ summary: '读取有权访问的记录媒体及其短期签名 URL' })
  getRecordMedia(@CurrentUser() user: AuthenticatedUser, @Param('id') recordId: string) {
    return this.mediaService.listRecordMedia(user.id, recordId);
  }

  @Post(':id/media/:mediaId')
  @ApiOperation({ summary: '将已完成的本人 RECORD 媒体关联到探索记录' })
  attachRecordMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') recordId: string,
    @Param('mediaId') mediaId: string,
    @Body() dto: AttachRecordMediaDto,
  ) {
    return this.mediaService.attachRecordMedia(user.id, recordId, mediaId, dto);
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
