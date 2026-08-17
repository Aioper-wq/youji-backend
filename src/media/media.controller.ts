import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { CreateUploadIntentDto } from './dto/create-upload-intent.dto';
import { GetMediaUrlQueryDto, MediaUrlVariant } from './dto/get-media-url-query.dto';
import { MediaService, type MediaResponse, type UploadIntentResponse } from './media.service';

@UseGuards(AccessTokenGuard)
@ApiTags('Media 媒体')
@ApiBearerAuth()
@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('upload-intent')
  @ApiOperation({ summary: '申请一次受限的腾讯云 COS 图片上传凭证' })
  createUploadIntent(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateUploadIntentDto,
  ): Promise<UploadIntentResponse> {
    return this.mediaService.createUploadIntent(user.id, dto);
  }

  @Post(':id/complete')
  @ApiOperation({ summary: '校验 COS 中真实对象并完成图片上传' })
  @ApiParam({ name: 'id', example: 'media_A1B2C3D4E5F6' })
  completeUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') mediaId: string,
  ): Promise<MediaResponse> {
    return this.mediaService.completeUpload(user.id, mediaId);
  }

  @Get(':id/url')
  @ApiOperation({ summary: '按当前权限生成短期私有媒体访问 URL' })
  @ApiParam({ name: 'id', example: 'media_A1B2C3D4E5F6' })
  getSignedReadUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') mediaId: string,
    @Query() query: GetMediaUrlQueryDto,
  ): Promise<{ media_id: string; signed_url: string; expires_at: Date }> {
    return this.mediaService.getSignedReadUrl(
      user.id,
      mediaId,
      query.variant ?? MediaUrlVariant.ORIGINAL,
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除未被业务引用的本人媒体' })
  @ApiParam({ name: 'id', example: 'media_A1B2C3D4E5F6' })
  deleteMedia(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') mediaId: string,
  ): Promise<{ deleted: true }> {
    return this.mediaService.deleteMedia(user.id, mediaId);
  }
}
