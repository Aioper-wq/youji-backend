import { Injectable } from '@nestjs/common';
import { MediaStatus, Prisma } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const mediaAssetInclude = {
  recordMedia: true,
  communityMedia: true,
  messages: { select: { id: true, messageId: true } },
  avatarForUser: { select: { id: true, userId: true } },
} satisfies Prisma.MediaAssetInclude;

export type MediaAssetDetail = Prisma.MediaAssetGetPayload<{
  include: typeof mediaAssetInclude;
}>;

@Injectable()
export class MediaRepository {
  constructor(private readonly prisma: PrismaService) {}

  create(data: Prisma.MediaAssetUncheckedCreateInput): Promise<MediaAssetDetail> {
    return this.prisma.mediaAsset.create({ data, include: mediaAssetInclude });
  }

  findByMediaId(mediaId: string): Promise<MediaAssetDetail | null> {
    return this.prisma.mediaAsset.findUnique({ where: { mediaId }, include: mediaAssetInclude });
  }

  findById(id: string): Promise<MediaAssetDetail | null> {
    return this.prisma.mediaAsset.findUnique({ where: { id }, include: mediaAssetInclude });
  }

  updateReady(
    id: string,
    data: Pick<
      Prisma.MediaAssetUncheckedUpdateInput,
      'thumbnailKey' | 'mimeType' | 'size' | 'width' | 'height' | 'hash'
    >,
  ): Promise<MediaAssetDetail> {
    return this.prisma.mediaAsset.update({
      where: { id },
      data: { ...data, status: MediaStatus.READY },
      include: mediaAssetInclude,
    });
  }

  updateStatus(id: string, status: MediaStatus): Promise<MediaAssetDetail> {
    return this.prisma.mediaAsset.update({
      where: { id },
      data: { status },
      include: mediaAssetInclude,
    });
  }

  softDelete(id: string): Promise<MediaAssetDetail> {
    return this.prisma.mediaAsset.update({
      where: { id },
      data: { status: MediaStatus.DELETED, deletedAt: new Date() },
      include: mediaAssetInclude,
    });
  }

  listExpiredPending(now: Date): Promise<MediaAssetDetail[]> {
    return this.prisma.mediaAsset.findMany({
      where: { status: MediaStatus.PENDING, expiresAt: { lt: now }, deletedAt: null },
      include: mediaAssetInclude,
    });
  }

  createRecordMedia(data: Prisma.RecordMediaUncheckedCreateInput) {
    return this.prisma.recordMedia.create({ data });
  }

  createCommunityMedia(data: Prisma.CommunityMediaUncheckedCreateInput) {
    return this.prisma.communityMedia.create({ data });
  }

  listCommunityAssets(postId: string): Promise<MediaAssetDetail[]> {
    return this.prisma.mediaAsset.findMany({
      where: { communityMedia: { is: { postId } }, deletedAt: null },
      include: mediaAssetInclude,
    });
  }
}
