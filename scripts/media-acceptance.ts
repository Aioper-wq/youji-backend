import 'dotenv/config';

import {
  ExplorerType,
  PlaceCategory,
  PlaceStatus,
  PrismaClient,
  TaskStatus,
  TaskType,
  TripTaskStatus,
} from '@prisma/client';
import { randomBytes } from 'node:crypto';
import sharp from 'sharp';

const apiBaseUrl = process.env.PHASE6_API_URL ?? 'http://127.0.0.1:3000/api/v1';
const prisma = new PrismaClient();

interface ApiEnvelope<T> {
  code: number;
  data: T;
}

interface TokenPair {
  access_token: string;
}

interface UploadIntent {
  media_id: string;
  object_key: string;
  upload: { method: 'PUT'; url: string; headers: { 'Content-Type': string } };
}

interface MediaResponse {
  media_id: string;
  status: string;
}

interface ProfileResponse {
  user_id: string;
  avatar: string | null;
  avatar_media_id: string | null;
}

interface ConversationResponse {
  conversation_id: string;
}

interface CommunityPostResponse {
  post_id: string;
  media: Array<{ media_id: string; watermark_required: boolean }>;
}

function fail(message: string): never {
  throw new Error(message);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    fail(message);
  }
}

async function request<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; body: ApiEnvelope<T> | null }> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const body = (await response.json()) as ApiEnvelope<T>;
  return { status: response.status, body };
}

async function api<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<T> {
  const response = await request<T>(path, options);
  if (
    response.status < 200 ||
    response.status >= 300 ||
    !response.body ||
    response.body.code !== 0
  ) {
    fail(`HTTP ${options.method ?? 'GET'} ${path} failed with status ${response.status}`);
  }
  return response.body.data;
}

async function expectStatus(
  expectedStatus: number,
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<void> {
  const response = await request(path, options);
  if (response.status !== expectedStatus) {
    fail(
      `HTTP ${options.method ?? 'GET'} ${path} expected ${expectedStatus}, received ${response.status}`,
    );
  }
}

async function register(email: string, nickname: string): Promise<TokenPair> {
  return api<TokenPair>('/auth/register', {
    method: 'POST',
    body: { email, password: 'Phase6-Cos-Acceptance-2026', nickname },
  });
}

async function createImage(
  background: { r: number; g: number; b: number },
  label: string,
): Promise<Buffer> {
  const svg = Buffer.from(
    `<svg width="1200" height="800" xmlns="http://www.w3.org/2000/svg"><text x="80" y="180" font-family="Arial" font-size="80" fill="white">${label}</text></svg>`,
    'utf8',
  );
  return sharp({ create: { width: 1200, height: 800, channels: 3, background } })
    .composite([{ input: svg }])
    .withMetadata({ exif: { IFD0: { Artist: 'youji-phase-six-acceptance' } } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function uploadAndComplete(
  token: string,
  purpose: 'RECORD' | 'CHAT' | 'AVATAR',
  targetId: string | undefined,
  image: Buffer,
): Promise<UploadIntent> {
  const intent = await api<UploadIntent>('/media/upload-intent', {
    method: 'POST',
    token,
    body: {
      purpose,
      ...(targetId ? { target_id: targetId } : {}),
      filename: `${purpose.toLowerCase()}-acceptance.jpg`,
      mime_type: 'image/jpeg',
      size: image.length,
    },
  });
  assert(intent.object_key.startsWith(`${purpose.toLowerCase()}/`), '服务端没有生成预期对象前缀');

  const upload = await fetch(intent.upload.url, {
    method: intent.upload.method,
    headers: intent.upload.headers,
    body: new Uint8Array(image),
  });
  assert(upload.ok, `COS signed PUT failed with HTTP ${upload.status}`);

  const completed = await api<MediaResponse>(`/media/${intent.media_id}/complete`, {
    method: 'POST',
    token,
  });
  assert(completed.status === 'READY', '媒体完成校验后未进入 READY 状态');
  return intent;
}

async function readSignedMedia(token: string, mediaId: string, variant?: 'original' | 'thumbnail') {
  const suffix = variant ? `?variant=${variant}` : '';
  const access = await api<{ media_id: string; signed_url: string }>(
    `/media/${mediaId}/url${suffix}`,
    {
      token,
    },
  );
  const response = await fetch(access.signed_url);
  assert(response.ok, `COS signed GET failed with HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function main(): Promise<void> {
  const health = await fetch(`${apiBaseUrl}/health`);
  assert(health.ok, '游记 API 未启动或健康检查失败');

  const runId = randomBytes(6).toString('hex');
  const ownerEmail = `phase6-owner-${runId}@example.test`;
  const peerEmail = `phase6-peer-${runId}@example.test`;
  const outsiderEmail = `phase6-outsider-${runId}@example.test`;
  const [ownerTokens, peerTokens, outsiderTokens] = await Promise.all([
    register(ownerEmail, '阶段六验收用户A'),
    register(peerEmail, '阶段六验收用户B'),
    register(outsiderEmail, '阶段六验收用户C'),
  ]);

  const [owner, peer] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { email: ownerEmail } }),
    prisma.user.findUniqueOrThrow({ where: { email: peerEmail } }),
  ]);
  const placeId = `place_${runId.toUpperCase()}`;
  const taskId = `task_${runId.toUpperCase()}`;
  const tripTaskId = `trip_${runId.toUpperCase()}`;
  const recordId = `record_${runId.toUpperCase()}`;
  const seeded = await prisma.$transaction(async (tx) => {
    const explorer = await tx.explorerProfile.create({
      data: { userId: owner.id, name: '阶段六探索者', type: ExplorerType.PERSONAL },
    });
    const place = await tx.place.create({
      data: {
        placeId,
        name: '阶段六 COS 验收地点',
        category: PlaceCategory.OTHER,
        status: PlaceStatus.PUBLISHED,
      },
    });
    const task = await tx.task.create({
      data: {
        taskId,
        title: '阶段六 COS 验收任务',
        category: 'OTHER',
        taskType: TaskType.FREE,
        status: TaskStatus.PUBLISHED,
        placeId: place.id,
      },
    });
    const trip = await tx.tripTask.create({
      data: {
        tripTaskId,
        userId: owner.id,
        explorerId: explorer.id,
        taskId: task.id,
        createdBy: owner.id,
        status: TripTaskStatus.COMPLETED,
        completedAt: new Date(),
      },
    });
    const record = await tx.record.create({
      data: {
        recordId,
        userId: owner.id,
        explorerId: explorer.id,
        tripTaskId: trip.id,
        taskId: task.id,
        placeId: place.id,
        title: '阶段六媒体验收记录',
        completedDate: new Date(),
        createdBy: owner.id,
      },
    });
    return { record };
  });

  await expectStatus(400, '/media/upload-intent', {
    method: 'POST',
    token: ownerTokens.access_token,
    body: {
      purpose: 'AVATAR',
      filename: 'not-an-image.svg',
      mime_type: 'image/svg+xml',
      size: 100,
    },
  });
  await expectStatus(400, '/media/upload-intent', {
    method: 'POST',
    token: ownerTokens.access_token,
    body: {
      purpose: 'AVATAR',
      filename: 'too-large.jpg',
      mime_type: 'image/jpeg',
      size: 100 * 1024 * 1024,
    },
  });

  const recordImage = await createImage({ r: 17, g: 82, b: 120 }, 'RECORD ORIGINAL');
  const recordIntent = await uploadAndComplete(
    ownerTokens.access_token,
    'RECORD',
    seeded.record.recordId,
    recordImage,
  );
  await api(`/records/${seeded.record.recordId}/media/${recordIntent.media_id}`, {
    method: 'POST',
    token: ownerTokens.access_token,
    body: { sort: 0 },
  });
  const recordMedia = await api<
    Array<{ media_id: string; signed_url: string; thumbnail_signed_url: string | null }>
  >(`/records/${seeded.record.recordId}/media`, { token: ownerTokens.access_token });
  assert(recordMedia.length === 1, 'RecordMedia 未关联到探索记录');
  const recordOriginal = await readSignedMedia(ownerTokens.access_token, recordIntent.media_id);
  assert(recordOriginal.equals(recordImage), 'Record 原图与 COS 上传内容不一致');
  const recordThumbnail = await readSignedMedia(
    ownerTokens.access_token,
    recordIntent.media_id,
    'thumbnail',
  );
  assert(recordThumbnail.length > 0, 'Record 缩略图不可访问');

  const post = await api<CommunityPostResponse>('/community/posts', {
    method: 'POST',
    token: ownerTokens.access_token,
    body: { source_type: 'RECORD', source_record_id: seeded.record.recordId, visibility: 'PUBLIC' },
  });
  const communityMediaId = post.media[0]?.media_id;
  assert(communityMediaId, '社区发布未生成 CommunityMedia');
  assert(post.media[0]?.watermark_required === true, 'CommunityMedia 未强制水印');
  assert(!('object_key' in post.media[0]), 'Community API 暴露了内部 object_key');
  const communityImage = await readSignedMedia(peerTokens.access_token, communityMediaId);
  const normalizedSource = await sharp(recordImage)
    .rotate()
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
  assert(!communityImage.equals(normalizedSource), '社区副本未检测到水印处理结果');
  const communityMetadata = await sharp(communityImage).metadata();
  assert(!communityMetadata.exif, '社区副本仍保留 EXIF 元数据');

  const [recordAsset, communityAsset, communityMedia] = await Promise.all([
    prisma.mediaAsset.findUniqueOrThrow({ where: { mediaId: recordIntent.media_id } }),
    prisma.mediaAsset.findUniqueOrThrow({ where: { mediaId: communityMediaId } }),
    prisma.communityMedia.findUniqueOrThrow({ where: { mediaId: communityMediaId } }),
  ]);
  assert(recordAsset.objectKey.startsWith('record/'), 'Record 原图对象键不在 record/ 前缀');
  assert(communityAsset.objectKey.startsWith('community/'), '社区副本对象键不在 community/ 前缀');
  assert(recordAsset.objectKey !== communityAsset.objectKey, '社区副本复用了 Record 原图对象键');
  assert(communityMedia.watermarkRequired, 'CommunityMedia 数据库未标记强制水印');

  await api(`/community/posts/${post.post_id}`, {
    method: 'DELETE',
    token: ownerTokens.access_token,
  });
  await expectStatus(404, `/media/${communityMediaId}/url`, { token: peerTokens.access_token });
  const recordAfterCommunityDelete = await readSignedMedia(
    ownerTokens.access_token,
    recordIntent.media_id,
  );
  assert(recordAfterCommunityDelete.equals(recordImage), '删除社区后误删了 Record 原图');
  const deletedCommunityAsset = await prisma.mediaAsset.findUniqueOrThrow({
    where: { mediaId: communityMediaId },
  });
  assert(deletedCommunityAsset.status === 'DELETED', '社区删除后媒体未标记 DELETED');

  const request = await api<{ request_id: string }>('/friends/requests', {
    method: 'POST',
    token: ownerTokens.access_token,
    body: { user_id: peer.userId },
  });
  await api(`/friends/requests/${request.request_id}/accept`, {
    method: 'POST',
    token: peerTokens.access_token,
  });
  const conversation = await api<ConversationResponse>(`/conversations/direct/${peer.userId}`, {
    method: 'POST',
    token: ownerTokens.access_token,
  });
  const chatImage = await createImage({ r: 157, g: 55, b: 55 }, 'CHAT IMAGE');
  const chatIntent = await uploadAndComplete(
    ownerTokens.access_token,
    'CHAT',
    conversation.conversation_id,
    chatImage,
  );
  const message = await api<{ type: string; payload: { media_id: string } }>(
    `/conversations/${conversation.conversation_id}/messages`,
    {
      method: 'POST',
      token: ownerTokens.access_token,
      body: { type: 'IMAGE', media_id: chatIntent.media_id },
    },
  );
  assert(
    message.type === 'IMAGE' && message.payload.media_id === chatIntent.media_id,
    '聊天图片消息无效',
  );
  const peerChatImage = await readSignedMedia(peerTokens.access_token, chatIntent.media_id);
  assert(peerChatImage.equals(chatImage), '会话成员无法读取聊天原图');
  await expectStatus(403, `/media/${chatIntent.media_id}/url`, {
    token: outsiderTokens.access_token,
  });

  const avatarImage = await createImage({ r: 43, g: 120, b: 79 }, 'AVATAR');
  const avatarIntent = await uploadAndComplete(
    ownerTokens.access_token,
    'AVATAR',
    undefined,
    avatarImage,
  );
  const profile = await api<ProfileResponse>('/users/me', {
    method: 'PATCH',
    token: ownerTokens.access_token,
    body: { avatar_media_id: avatarIntent.media_id },
  });
  assert(
    profile.avatar_media_id === avatarIntent.media_id && profile.avatar,
    '头像未绑定或未返回访问地址',
  );
  const avatarRead = await fetch(profile.avatar);
  assert(avatarRead.ok, `头像签名访问失败，HTTP ${avatarRead.status}`);
  const avatarBytes = Buffer.from(await avatarRead.arrayBuffer());
  assert(avatarBytes.equals(avatarImage), '头像 COS 原图不一致');
  const ownerAfterAvatar = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
  assert(ownerAfterAvatar.avatarMediaAssetId, '用户未持久化 avatar_media_asset_id');

  process.stdout.write(
    'Media acceptance PASS: Record, Community copy/watermark, Chat authorization, Avatar, PostgreSQL and COS verified.\n',
  );
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : 'Media acceptance failed'}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
