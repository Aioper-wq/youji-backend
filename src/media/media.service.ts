import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  forwardRef,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaPurpose, MediaStatus, RecordMediaType } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';

import { ChatService } from '../chat/chat.service';
import { generatePublicId } from '../common/utils/public-id.util';
import { CommunityService } from '../community/community.service';
import { RecordsService } from '../records/records.service';
import { UserRepository } from '../users/repositories/user.repository';
import { CosService } from './cos.service';
import { AttachRecordMediaDto, CreateUploadIntentDto } from './dto/create-upload-intent.dto';
import { MediaUrlVariant } from './dto/get-media-url-query.dto';
import { MediaRepository, type MediaAssetDetail } from './repositories/media.repository';

const SUPPORTED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

interface ImageMetadata {
  mimeType: string;
  width: number;
  height: number;
  size: number;
  hash: string;
}

interface CommunitySourceMedia {
  id: string;
  mediaId: string;
  mediaAssetId: string | null;
  objectKey: string;
  sort: number;
}

export interface MediaResponse {
  media_id: string;
  purpose: MediaPurpose;
  target_id: string | null;
  status: MediaStatus;
  mime_type: string | null;
  size: number | null;
  width: number | null;
  height: number | null;
  thumbnail_available: boolean;
  created_at: Date;
}

export interface UploadIntentResponse {
  media_id: string;
  object_key: string;
  upload: { method: 'PUT'; url: string; headers: { 'Content-Type': string } };
  expires_at: Date;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly mediaRepository: MediaRepository,
    private readonly cosService: CosService,
    private readonly configService: ConfigService,
    private readonly userRepository: UserRepository,
    @Inject(forwardRef(() => RecordsService))
    private readonly recordsService: RecordsService,
    @Inject(forwardRef(() => CommunityService))
    private readonly communityService: CommunityService,
    @Inject(forwardRef(() => ChatService))
    private readonly chatService: ChatService,
  ) {}

  async createUploadIntent(
    userId: string,
    dto: CreateUploadIntentDto,
  ): Promise<UploadIntentResponse> {
    this.assertFilename(dto.filename);
    const mimeType = this.normalizeMimeType(dto.mime_type);
    this.assertSupportedImageMimeType(mimeType);
    const maxBytes = this.getPositiveConfig('MEDIA_IMAGE_MAX_BYTES', 20 * 1024 * 1024);
    if (dto.size > maxBytes) {
      throw new BadRequestException(`图片大小不能超过 ${maxBytes} 字节`);
    }
    const targetId = dto.target_id?.trim() || null;
    await this.assertUploadTarget(userId, dto.purpose, targetId);

    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('用户不存在');
    }
    const mediaId = generatePublicId('media');
    const objectKey = this.buildObjectKey(dto.purpose, user.userId, targetId, mimeType);
    const expiresAt = new Date(
      Date.now() + this.getPositiveConfig('COS_UPLOAD_INTENT_EXPIRES', 900) * 1000,
    );

    const signedUrl = this.cosService.createSignedUploadUrl(
      objectKey,
      this.getPositiveConfig('COS_UPLOAD_INTENT_EXPIRES', 900),
    );
    await this.mediaRepository.create({
      id: randomUUID(),
      mediaId,
      ownerUserId: userId,
      purpose: dto.purpose,
      targetId,
      objectKey,
      requestedMimeType: mimeType,
      expectedSize: dto.size,
      expiresAt,
    });
    return {
      media_id: mediaId,
      object_key: objectKey,
      upload: { method: 'PUT', url: signedUrl, headers: { 'Content-Type': mimeType } },
      expires_at: expiresAt,
    };
  }

  async completeUpload(userId: string, mediaId: string): Promise<MediaResponse> {
    const asset = await this.requireOwnedAsset(userId, mediaId);
    if (asset.status === MediaStatus.READY) {
      return this.toMediaResponse(asset);
    }
    if (asset.status !== MediaStatus.PENDING || asset.deletedAt || asset.expiresAt <= new Date()) {
      throw new ConflictException('当前媒体不处于可完成上传状态');
    }

    await this.mediaRepository.updateStatus(asset.id, MediaStatus.UPLOADED);
    try {
      const head = await this.cosService.headObject(asset.objectKey);
      if (head.contentLength !== asset.expectedSize) {
        throw new BadRequestException('COS 对象大小与上传申请不一致');
      }
      const headMimeType = this.normalizeMimeType(head.contentType ?? '');
      if (headMimeType !== asset.requestedMimeType) {
        throw new BadRequestException('COS 对象 Content-Type 与上传申请不一致');
      }

      const image = await this.cosService.downloadObject(asset.objectKey);
      if (image.length !== asset.expectedSize) {
        throw new BadRequestException('COS 对象实际内容大小与上传申请不一致');
      }
      const metadata = await this.inspectImage(image, asset.requestedMimeType);
      const thumbnail = await this.createThumbnail(image);
      const thumbnailKey = this.buildThumbnailKey(asset.objectKey);
      await this.cosService.putObject(thumbnailKey, thumbnail, 'image/jpeg');
      const ready = await this.mediaRepository.updateReady(asset.id, {
        thumbnailKey,
        mimeType: metadata.mimeType,
        size: metadata.size,
        width: metadata.width,
        height: metadata.height,
        hash: metadata.hash,
      });
      this.logger.log({ media_id: mediaId, object_key: asset.objectKey, status: ready.status });
      return this.toMediaResponse(ready);
    } catch (error: unknown) {
      await this.mediaRepository.updateStatus(asset.id, MediaStatus.FAILED);
      this.logger.warn({
        media_id: mediaId,
        object_key: asset.objectKey,
        status: MediaStatus.FAILED,
        error: error instanceof Error ? error.message : 'unknown',
      });
      throw error;
    }
  }

  async getSignedReadUrl(
    userId: string,
    mediaId: string,
    variant: MediaUrlVariant = MediaUrlVariant.ORIGINAL,
  ): Promise<{ media_id: string; signed_url: string; expires_at: Date }> {
    const asset = await this.requireReadyAsset(mediaId);
    await this.assertCanRead(userId, asset);
    const expiresIn = this.getPositiveConfig('COS_SIGNED_URL_EXPIRES', 600);
    const objectKey =
      variant === MediaUrlVariant.THUMBNAIL ? this.requireThumbnailKey(asset) : asset.objectKey;
    return {
      media_id: asset.mediaId,
      signed_url: this.cosService.createSignedReadUrl(objectKey, expiresIn),
      expires_at: new Date(Date.now() + expiresIn * 1000),
    };
  }

  async attachRecordMedia(
    userId: string,
    recordId: string,
    mediaId: string,
    dto: AttachRecordMediaDto,
  ): Promise<MediaResponse> {
    const record = await this.recordsService.requireManageableRecord(userId, recordId);
    const asset = await this.requireOwnedReadyAsset(userId, mediaId, MediaPurpose.RECORD, recordId);
    if (asset.recordMedia) {
      throw new ConflictException('该媒体已关联到探索记录');
    }
    await this.mediaRepository.createRecordMedia({
      id: randomUUID(),
      mediaId: asset.mediaId,
      mediaAssetId: asset.id,
      recordId: record.id,
      uploaderUserId: userId,
      mediaType: RecordMediaType.IMAGE,
      objectKey: asset.objectKey,
      thumbnailKey: asset.thumbnailKey,
      width: asset.width,
      height: asset.height,
      size: asset.size,
      mimeType: asset.mimeType,
      sort: dto.sort ?? 0,
    });
    return this.toMediaResponse(asset);
  }

  async listRecordMedia(
    userId: string,
    recordId: string,
  ): Promise<
    Array<{
      media_id: string;
      mime_type: string | null;
      width: number | null;
      height: number | null;
      size: number | null;
      signed_url: string;
      thumbnail_signed_url: string | null;
      expires_at: Date;
      sort: number;
    }>
  > {
    const record = await this.recordsService.requireAccessibleRecord(userId, recordId);
    const expiresIn = this.getPositiveConfig('COS_SIGNED_URL_EXPIRES', 600);
    const expiresAt = new Date(Date.now() + expiresIn * 1000);
    return Promise.all(
      record.media
        .filter((media) => media.mediaAssetId)
        .map(async (media) => {
          const asset = await this.requireReadyAsset(media.mediaId);
          return {
            media_id: asset.mediaId,
            mime_type: asset.mimeType,
            width: asset.width,
            height: asset.height,
            size: asset.size,
            signed_url: this.cosService.createSignedReadUrl(asset.objectKey, expiresIn),
            thumbnail_signed_url: asset.thumbnailKey
              ? this.cosService.createSignedReadUrl(asset.thumbnailKey, expiresIn)
              : null,
            expires_at: expiresAt,
            sort: media.sort,
          };
        }),
    );
  }

  async buildChatImagePayload(
    userId: string,
    conversationId: string,
    mediaId: string,
  ): Promise<{ mediaAssetId: string; payload: Record<string, string | number | null> }> {
    const asset = await this.requireOwnedReadyAsset(
      userId,
      mediaId,
      MediaPurpose.CHAT,
      conversationId,
    );
    return {
      mediaAssetId: asset.id,
      payload: {
        target_type: 'IMAGE',
        media_id: asset.mediaId,
        mime_type: asset.mimeType,
        width: asset.width,
        height: asset.height,
        size: asset.size,
        snapshot_at: new Date().toISOString(),
      },
    };
  }

  async assertAvatarMedia(userId: string, mediaId: string): Promise<string> {
    const asset = await this.requireOwnedReadyAsset(userId, mediaId, MediaPurpose.AVATAR, null);
    return asset.id;
  }

  async getAvatarReadAccess(
    userId: string,
    mediaAssetId: string,
  ): Promise<{ media_id: string; signed_url: string; expires_at: Date } | null> {
    const asset = await this.mediaRepository.findById(mediaAssetId);
    if (
      !asset ||
      asset.ownerUserId !== userId ||
      asset.purpose !== MediaPurpose.AVATAR ||
      asset.status !== MediaStatus.READY ||
      asset.deletedAt
    ) {
      return null;
    }
    const expiresIn = this.getPositiveConfig('COS_SIGNED_URL_EXPIRES', 600);
    return {
      media_id: asset.mediaId,
      signed_url: this.cosService.createSignedReadUrl(asset.objectKey, expiresIn),
      expires_at: new Date(Date.now() + expiresIn * 1000),
    };
  }

  async createCommunityCopies(
    ownerUserId: string,
    ownerPublicUserId: string,
    post: { id: string; postId: string },
    sourceMedia: CommunitySourceMedia[],
  ): Promise<void> {
    for (const source of sourceMedia) {
      if (!source.mediaAssetId) {
        throw new ConflictException('该探索媒体尚未完成正式 COS 迁移，不能发布社区');
      }
      const sourceAsset = await this.mediaRepository.findById(source.mediaAssetId);
      if (
        !sourceAsset ||
        sourceAsset.ownerUserId !== ownerUserId ||
        sourceAsset.status !== MediaStatus.READY ||
        sourceAsset.deletedAt
      ) {
        throw new ConflictException('探索媒体未就绪，不能发布社区');
      }

      const mediaId = generatePublicId('media');
      const objectKey = `community/${ownerPublicUserId}/${post.postId}/${randomUUID()}.jpg`;
      const asset = await this.mediaRepository.create({
        id: randomUUID(),
        mediaId,
        ownerUserId,
        purpose: MediaPurpose.COMMUNITY,
        targetId: post.postId,
        status: MediaStatus.PROCESSING,
        objectKey,
        requestedMimeType: 'image/jpeg',
        expectedSize: sourceAsset.size ?? 0,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      try {
        const sourceBuffer = await this.cosService.downloadObject(sourceAsset.objectKey);
        const processed = await this.createCommunityImage(sourceBuffer, ownerPublicUserId);
        const thumbnail = await this.createThumbnail(processed.buffer);
        const thumbnailKey = this.buildThumbnailKey(objectKey);
        await this.cosService.putObject(objectKey, processed.buffer, 'image/jpeg');
        await this.cosService.putObject(thumbnailKey, thumbnail, 'image/jpeg');
        const ready = await this.mediaRepository.updateReady(asset.id, {
          thumbnailKey,
          mimeType: 'image/jpeg',
          size: processed.buffer.length,
          width: processed.width,
          height: processed.height,
          hash: createHash('sha256').update(processed.buffer).digest('hex'),
        });
        await this.mediaRepository.createCommunityMedia({
          id: randomUUID(),
          mediaId: ready.mediaId,
          mediaAssetId: ready.id,
          postId: post.id,
          mediaType: RecordMediaType.IMAGE,
          sourceRecordMediaId: source.id,
          objectKey: ready.objectKey,
          thumbnailKey: ready.thumbnailKey,
          watermarkRequired: true,
          width: ready.width,
          height: ready.height,
          size: ready.size,
          mimeType: ready.mimeType,
          sort: source.sort,
        });
      } catch {
        await this.mediaRepository.updateStatus(asset.id, MediaStatus.FAILED);
        throw new BadGatewayException('社区图片处理失败，原始探索记录未受影响');
      }
    }
  }

  async deleteCommunityAssetsBestEffort(postId: string): Promise<void> {
    const assets = await this.mediaRepository.listCommunityAssets(postId);
    for (const asset of assets) {
      try {
        await this.deleteCosObjects(asset);
        await this.mediaRepository.softDelete(asset.id);
      } catch (error: unknown) {
        this.logger.warn({
          media_id: asset.mediaId,
          object_key: asset.objectKey,
          status: 'DELETE_RETRY_REQUIRED',
          error: error instanceof Error ? error.message : 'unknown',
        });
      }
    }
  }

  async deleteMedia(userId: string, mediaId: string): Promise<{ deleted: true }> {
    const asset = await this.requireOwnedAsset(userId, mediaId);
    if (asset.deletedAt || asset.status === MediaStatus.DELETED) {
      return { deleted: true };
    }
    if (
      asset.recordMedia ||
      asset.communityMedia ||
      asset.messages.length > 0 ||
      asset.avatarForUser
    ) {
      throw new ConflictException('媒体仍被业务引用，不能直接删除');
    }
    if (asset.status !== MediaStatus.PENDING) {
      await this.deleteCosObjects(asset);
    }
    await this.mediaRepository.softDelete(asset.id);
    return { deleted: true };
  }

  async cleanupExpiredPending(): Promise<number> {
    const assets = await this.mediaRepository.listExpiredPending(new Date());
    let cleaned = 0;
    for (const asset of assets) {
      try {
        await this.deleteCosObjects(asset);
        await this.mediaRepository.softDelete(asset.id);
        cleaned += 1;
      } catch (error: unknown) {
        this.logger.warn({
          media_id: asset.mediaId,
          object_key: asset.objectKey,
          status: 'PENDING_CLEANUP_RETRY_REQUIRED',
          error: error instanceof Error ? error.message : 'unknown',
        });
      }
    }
    return cleaned;
  }

  private async assertUploadTarget(
    userId: string,
    purpose: MediaPurpose,
    targetId: string | null,
  ): Promise<void> {
    if (purpose === MediaPurpose.AVATAR) {
      if (targetId) {
        throw new BadRequestException('AVATAR 上传不接受 target_id');
      }
      return;
    }
    if (!targetId) {
      throw new BadRequestException(`${purpose} 上传必须提供 target_id`);
    }
    if (purpose === MediaPurpose.RECORD) {
      await this.recordsService.requireManageableRecord(userId, targetId);
      return;
    }
    if (purpose === MediaPurpose.CHAT) {
      await this.chatService.assertCanSendToConversation(userId, targetId);
      return;
    }
    throw new ForbiddenException('COMMUNITY 媒体只能由服务端从探索媒体生成');
  }

  private async assertCanRead(userId: string, asset: MediaAssetDetail): Promise<void> {
    switch (asset.purpose) {
      case MediaPurpose.RECORD:
        await this.recordsService.requireAccessibleRecord(userId, this.requireTargetId(asset));
        return;
      case MediaPurpose.COMMUNITY:
        await this.communityService.assertCanAccessPost(userId, this.requireTargetId(asset));
        return;
      case MediaPurpose.CHAT:
        await this.chatService.getConversation(userId, this.requireTargetId(asset));
        return;
      case MediaPurpose.AVATAR:
        return;
    }
  }

  private async requireOwnedAsset(userId: string, mediaId: string): Promise<MediaAssetDetail> {
    const asset = await this.mediaRepository.findByMediaId(mediaId);
    if (!asset || asset.ownerUserId !== userId || asset.deletedAt) {
      throw new NotFoundException('媒体不存在或无权访问');
    }
    return asset;
  }

  private async requireReadyAsset(mediaId: string): Promise<MediaAssetDetail> {
    const asset = await this.mediaRepository.findByMediaId(mediaId);
    if (!asset || asset.deletedAt || asset.status !== MediaStatus.READY) {
      throw new NotFoundException('媒体不存在或尚未就绪');
    }
    return asset;
  }

  private async requireOwnedReadyAsset(
    userId: string,
    mediaId: string,
    purpose: MediaPurpose,
    targetId: string | null,
  ): Promise<MediaAssetDetail> {
    const asset = await this.requireOwnedAsset(userId, mediaId);
    if (
      asset.status !== MediaStatus.READY ||
      asset.purpose !== purpose ||
      asset.targetId !== targetId
    ) {
      throw new ConflictException('媒体用途、目标或状态不匹配');
    }
    return asset;
  }

  private async inspectImage(buffer: Buffer, expectedMimeType: string): Promise<ImageMetadata> {
    const detectedMimeType = this.detectImageMimeType(buffer);
    if (detectedMimeType !== expectedMimeType) {
      throw new BadRequestException('图片实际格式与声明 MIME 类型不一致');
    }
    const metadata = await sharp(buffer, { limitInputPixels: 50_000_000 }).metadata();
    if (!metadata.width || !metadata.height) {
      throw new BadRequestException('无法读取图片尺寸');
    }
    return {
      mimeType: detectedMimeType,
      width: metadata.width,
      height: metadata.height,
      size: buffer.length,
      hash: createHash('sha256').update(buffer).digest('hex'),
    };
  }

  private async createThumbnail(buffer: Buffer): Promise<Buffer> {
    return sharp(buffer, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  }

  private async createCommunityImage(
    source: Buffer,
    publicUserId: string,
  ): Promise<{ buffer: Buffer; width: number; height: number }> {
    const normalized = await sharp(source, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    const watermarkWidth = Math.min(760, normalized.info.width);
    const watermarkHeight = Math.min(70, normalized.info.height);
    const fontSize = Math.max(1, Math.min(30, Math.floor(watermarkHeight * 0.55)));
    const watermark = Buffer.from(
      `<svg width="${watermarkWidth}" height="${watermarkHeight}" xmlns="http://www.w3.org/2000/svg"><rect x="0" y="0" width="${watermarkWidth}" height="${watermarkHeight}" rx="8" fill="rgba(0,0,0,0.38)"/><text x="${Math.max(1, Math.floor(watermarkWidth * 0.03))}" y="${Math.max(1, Math.floor(watermarkHeight * 0.66))}" font-family="Arial, sans-serif" font-size="${fontSize}" fill="rgba(255,255,255,0.90)">游记 · ID ${this.escapeSvgText(publicUserId)}</text></svg>`,
      'utf8',
    );
    const result = await sharp(normalized.data)
      .composite([{ input: watermark, gravity: 'southeast' }])
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    return { buffer: result.data, width: result.info.width, height: result.info.height };
  }

  private async deleteCosObjects(asset: MediaAssetDetail): Promise<void> {
    await this.cosService.deleteObject(asset.objectKey);
    if (asset.thumbnailKey) {
      await this.cosService.deleteObject(asset.thumbnailKey);
    }
  }

  private buildObjectKey(
    purpose: MediaPurpose,
    publicUserId: string,
    targetId: string | null,
    mimeType: string,
  ): string {
    const extension = MIME_EXTENSIONS[mimeType];
    const identifier = randomUUID();
    switch (purpose) {
      case MediaPurpose.RECORD:
        return `record/${publicUserId}/${targetId}/${identifier}.${extension}`;
      case MediaPurpose.CHAT:
        return `chat/${targetId}/${identifier}.${extension}`;
      case MediaPurpose.AVATAR:
        return `avatar/${publicUserId}/${identifier}.${extension}`;
      case MediaPurpose.COMMUNITY:
        throw new ForbiddenException('COMMUNITY object_key 只能由服务端生成');
    }
  }

  private buildThumbnailKey(objectKey: string): string {
    const extensionIndex = objectKey.lastIndexOf('.');
    const base = extensionIndex > 0 ? objectKey.slice(0, extensionIndex) : objectKey;
    return `${base}-thumb.jpg`;
  }

  private detectImageMimeType(buffer: Buffer): string | null {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    ) {
      return 'image/png';
    }
    if (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return 'image/webp';
    }
    return null;
  }

  private normalizeMimeType(value: string): string {
    return value.split(';', 1)[0].trim().toLowerCase();
  }

  private assertSupportedImageMimeType(mimeType: string): void {
    if (!SUPPORTED_IMAGE_MIME_TYPES.has(mimeType)) {
      throw new BadRequestException('当前仅支持 image/jpeg、image/png、image/webp 图片');
    }
  }

  private assertFilename(filename: string): void {
    if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
      throw new BadRequestException('filename 不合法');
    }
  }

  private requireTargetId(asset: MediaAssetDetail): string {
    if (!asset.targetId) {
      throw new ConflictException('媒体缺少权限目标');
    }
    return asset.targetId;
  }

  private requireThumbnailKey(asset: MediaAssetDetail): string {
    if (!asset.thumbnailKey) {
      throw new NotFoundException('媒体缩略图尚未就绪');
    }
    return asset.thumbnailKey;
  }

  private getPositiveConfig(name: string, fallback: number): number {
    const value = this.configService.get<number>(name, fallback);
    return Number.isInteger(value) && value > 0 ? value : fallback;
  }

  private toMediaResponse(asset: MediaAssetDetail): MediaResponse {
    return {
      media_id: asset.mediaId,
      purpose: asset.purpose,
      target_id: asset.targetId,
      status: asset.status,
      mime_type: asset.mimeType,
      size: asset.size,
      width: asset.width,
      height: asset.height,
      thumbnail_available: Boolean(asset.thumbnailKey),
      created_at: asset.createdAt,
    };
  }

  private escapeSvgText(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
      const escaped: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&apos;',
      };
      return escaped[character];
    });
  }
}
