import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { MediaPurpose, MediaStatus } from '@prisma/client';

import type { ChatService } from '../src/chat/chat.service';
import type { CommunityService } from '../src/community/community.service';
import type { RecordsService } from '../src/records/records.service';
import type { CosService } from '../src/media/cos.service';
import { MediaService } from '../src/media/media.service';
import { MediaUrlVariant } from '../src/media/dto/get-media-url-query.dto';
import type { MediaAssetDetail, MediaRepository } from '../src/media/repositories/media.repository';
import type { UserRepository } from '../src/users/repositories/user.repository';

const ownerId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const recordId = 'record_1234567890ABCDEF';
const conversationId = 'conversation_1234567890ABCDEF';
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const asset = (overrides: Record<string, unknown> = {}) =>
  ({
    id: '1e384cb5-8018-446d-9baa-1c2031d714b2',
    mediaId: 'media_1234567890ABCDEF',
    ownerUserId: ownerId,
    purpose: MediaPurpose.RECORD,
    targetId: recordId,
    status: MediaStatus.PENDING,
    objectKey: 'record/YJOWNER/record_1234567890ABCDEF/photo.png',
    thumbnailKey: null,
    requestedMimeType: 'image/png',
    expectedSize: png.length,
    mimeType: null,
    size: null,
    width: null,
    height: null,
    hash: null,
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date('2026-08-17T00:00:00.000Z'),
    updatedAt: new Date('2026-08-17T00:00:00.000Z'),
    deletedAt: null,
    recordMedia: null,
    communityMedia: null,
    messages: [],
    avatarForUser: null,
    ...overrides,
  }) as unknown as MediaAssetDetail;

describe('MediaService', () => {
  const mediaRepository = {
    create: jest.fn(),
    findByMediaId: jest.fn(),
    findById: jest.fn(),
    updateStatus: jest.fn(),
    updateReady: jest.fn(),
    createRecordMedia: jest.fn(),
    createCommunityMedia: jest.fn(),
    listCommunityAssets: jest.fn(),
    softDelete: jest.fn(),
    listExpiredPending: jest.fn(),
  } as unknown as MediaRepository;
  const cosService = {
    createSignedUploadUrl: jest.fn(),
    createSignedReadUrl: jest.fn(),
    headObject: jest.fn(),
    downloadObject: jest.fn(),
    putObject: jest.fn(),
    deleteObject: jest.fn(),
  } as unknown as CosService;
  const configGet = jest.fn((_: string, fallback?: number) => fallback);
  const configService = {
    get: configGet,
  } as unknown as ConfigService;
  const userRepository = { findById: jest.fn() } as unknown as UserRepository;
  const recordsService = {
    requireManageableRecord: jest.fn(),
    requireAccessibleRecord: jest.fn(),
  } as unknown as RecordsService;
  const communityService = { assertCanAccessPost: jest.fn() } as unknown as CommunityService;
  const chatService = {
    getConversation: jest.fn(),
    assertCanSendToConversation: jest.fn(),
  } as unknown as ChatService;
  let service: MediaService;

  beforeEach(() => {
    jest.clearAllMocks();
    configGet.mockImplementation((_: string, fallback?: number) => fallback);
    service = new MediaService(
      mediaRepository,
      cosService,
      configService,
      userRepository,
      recordsService,
      communityService,
      chatService,
    );
    jest
      .mocked(cosService.createSignedUploadUrl)
      .mockReturnValue('https://cos.example/upload-signature');
    jest
      .mocked(cosService.createSignedReadUrl)
      .mockReturnValue('https://cos.example/read-signature');
    jest
      .mocked(userRepository.findById)
      .mockResolvedValue({ id: ownerId, userId: 'YJOWNER' } as never);
    jest.mocked(recordsService.requireAccessibleRecord).mockResolvedValue({} as never);
  });

  it('generates a server-owned avatar object key and a limited upload URL', async () => {
    const intent = await service.createUploadIntent(ownerId, {
      purpose: MediaPurpose.AVATAR,
      filename: 'my-photo.png',
      mime_type: 'image/png',
      size: png.length,
    });
    expect(intent.object_key).toMatch(/^avatar\/YJOWNER\/[0-9a-f-]+\.png$/);
    expect(intent.upload).toEqual({
      method: 'PUT',
      url: 'https://cos.example/upload-signature',
      headers: { 'Content-Type': 'image/png' },
    });
    expect(mediaRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ purpose: MediaPurpose.AVATAR, targetId: null }),
    );
  });

  it('verifies COS size, declared MIME, magic bytes, metadata and thumbnail before READY', async () => {
    const pending = asset();
    const ready = asset({
      status: MediaStatus.READY,
      thumbnailKey: 'record/YJOWNER/record_1234567890ABCDEF/photo-thumb.jpg',
      mimeType: 'image/png',
      size: png.length,
      width: 1,
      height: 1,
    });
    jest.mocked(mediaRepository.findByMediaId).mockResolvedValue(pending);
    jest.mocked(mediaRepository.updateStatus).mockResolvedValue(pending);
    jest.mocked(mediaRepository.updateReady).mockResolvedValue(ready);
    jest.mocked(cosService.headObject).mockResolvedValue({
      contentType: 'image/png',
      contentLength: png.length,
      requestId: 'request-id',
    });
    jest.mocked(cosService.downloadObject).mockResolvedValue(png);

    await expect(service.completeUpload(ownerId, pending.mediaId)).resolves.toMatchObject({
      status: MediaStatus.READY,
      width: 1,
      height: 1,
      thumbnail_available: true,
    });
    expect(cosService.putObject).toHaveBeenCalledWith(
      expect.stringMatching(/-thumb\.jpg$/),
      expect.any(Buffer),
      'image/jpeg',
    );
  });

  it('rejects unsupported MIME types and oversized image intents before COS signing', async () => {
    await expect(
      service.createUploadIntent(ownerId, {
        purpose: MediaPurpose.AVATAR,
        filename: 'bad.svg',
        mime_type: 'image/svg+xml',
        size: 100,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    configGet.mockImplementation((name: string, fallback?: number) =>
      name === 'MEDIA_IMAGE_MAX_BYTES' ? 3 : fallback,
    );
    await expect(
      service.createUploadIntent(ownerId, {
        purpose: MediaPurpose.AVATAR,
        filename: 'large.jpg',
        mime_type: 'image/jpeg',
        size: 4,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(cosService.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('does not create a signed Record URL when Record permission is denied', async () => {
    jest
      .mocked(mediaRepository.findByMediaId)
      .mockResolvedValue(asset({ status: MediaStatus.READY }));
    jest.mocked(recordsService.requireAccessibleRecord).mockRejectedValue(new ForbiddenException());

    await expect(
      service.getSignedReadUrl('another-user', 'media_1234567890ABCDEF'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(cosService.createSignedReadUrl).not.toHaveBeenCalled();
  });

  it('creates a signed thumbnail URL only after the same media permission check', async () => {
    jest.mocked(mediaRepository.findByMediaId).mockResolvedValue(
      asset({
        status: MediaStatus.READY,
        thumbnailKey: 'record/YJOWNER/record_1234567890ABCDEF/photo-thumb.jpg',
      }),
    );

    await expect(
      service.getSignedReadUrl(ownerId, 'media_1234567890ABCDEF', MediaUrlVariant.THUMBNAIL),
    ).resolves.toMatchObject({ media_id: 'media_1234567890ABCDEF' });
    expect(cosService.createSignedReadUrl).toHaveBeenCalledWith(
      'record/YJOWNER/record_1234567890ABCDEF/photo-thumb.jpg',
      expect.any(Number),
    );
  });

  it('builds chat image payloads only from the sender-owned ready CHAT media', async () => {
    jest.mocked(mediaRepository.findByMediaId).mockResolvedValue(
      asset({
        purpose: MediaPurpose.CHAT,
        targetId: conversationId,
        status: MediaStatus.READY,
        mimeType: 'image/png',
        size: png.length,
        width: 1,
        height: 1,
      }),
    );

    await expect(
      service.buildChatImagePayload(ownerId, conversationId, 'media_1234567890ABCDEF'),
    ).resolves.toMatchObject({
      mediaAssetId: '1e384cb5-8018-446d-9baa-1c2031d714b2',
      payload: { target_type: 'IMAGE', media_id: 'media_1234567890ABCDEF' },
    });
  });

  it('rejects CHAT upload intents when the existing conversation is blocked', async () => {
    jest
      .mocked(chatService.assertCanSendToConversation)
      .mockRejectedValue(new ForbiddenException('双方存在拉黑关系'));

    await expect(
      service.createUploadIntent(ownerId, {
        purpose: MediaPurpose.CHAT,
        target_id: conversationId,
        filename: 'blocked.png',
        mime_type: 'image/png',
        size: png.length,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(cosService.createSignedUploadUrl).not.toHaveBeenCalled();
  });

  it('creates an independent watermarked community object and never overwrites the Record original', async () => {
    const sourceAsset = asset({
      status: MediaStatus.READY,
      mimeType: 'image/png',
      size: png.length,
    });
    const processing = asset({
      id: '2e384cb5-8018-446d-9baa-1c2031d714b2',
      mediaId: 'media_COMMUNITYCOPY',
      purpose: MediaPurpose.COMMUNITY,
      targetId: 'post_1234567890ABCDEF',
      objectKey: 'community/YJOWNER/post_1234567890ABCDEF/copy.jpg',
      status: MediaStatus.PROCESSING,
    });
    const ready = asset({
      ...processing,
      status: MediaStatus.READY,
      thumbnailKey: 'community/YJOWNER/post_1234567890ABCDEF/copy-thumb.jpg',
      mimeType: 'image/jpeg',
      size: 100,
      width: 1,
      height: 1,
    });
    jest.mocked(mediaRepository.findById).mockResolvedValue(sourceAsset);
    jest.mocked(mediaRepository.create).mockResolvedValue(processing);
    jest.mocked(mediaRepository.updateReady).mockResolvedValue(ready);
    jest.mocked(cosService.downloadObject).mockResolvedValue(png);

    await service.createCommunityCopies(
      ownerId,
      'YJOWNER',
      { id: '3e384cb5-8018-446d-9baa-1c2031d714b2', postId: 'post_1234567890ABCDEF' },
      [
        {
          id: '4e384cb5-8018-446d-9baa-1c2031d714b2',
          mediaId: sourceAsset.mediaId,
          mediaAssetId: sourceAsset.id,
          objectKey: sourceAsset.objectKey,
          sort: 0,
        },
      ],
    );

    expect(cosService.downloadObject).toHaveBeenCalledWith(sourceAsset.objectKey);
    expect(cosService.putObject).toHaveBeenCalledWith(
      expect.stringMatching(/^community\/YJOWNER\/post_1234567890ABCDEF\//),
      expect.any(Buffer),
      'image/jpeg',
    );
    expect(cosService.putObject).not.toHaveBeenCalledWith(
      sourceAsset.objectKey,
      expect.anything(),
      expect.anything(),
    );
    expect(mediaRepository.createCommunityMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        watermarkRequired: true,
        sourceRecordMediaId: '4e384cb5-8018-446d-9baa-1c2031d714b2',
      }),
    );
  });

  it('refuses to delete referenced media and cleans expired orphan upload intents', async () => {
    jest
      .mocked(mediaRepository.findByMediaId)
      .mockResolvedValue(asset({ status: MediaStatus.READY, recordMedia: { id: 'record-media' } }));
    await expect(service.deleteMedia(ownerId, 'media_1234567890ABCDEF')).rejects.toBeInstanceOf(
      ConflictException,
    );

    const orphan = asset({ expiresAt: new Date(Date.now() - 1_000) });
    jest.mocked(mediaRepository.listExpiredPending).mockResolvedValue([orphan]);
    await expect(service.cleanupExpiredPending()).resolves.toBe(1);
    expect(cosService.deleteObject).toHaveBeenCalledWith(orphan.objectKey);
    expect(mediaRepository.softDelete).toHaveBeenCalledWith(orphan.id);
  });
});
