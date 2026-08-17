import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CommunityCommentStatus,
  CommunityPostStatus,
  CommunitySourceType,
  CommunityVisibility,
  Prisma,
} from '@prisma/client';

import { generatePublicId } from '../common/utils/public-id.util';
import { FriendsService } from '../friends/friends.service';
import { RecordRepository } from '../records/repositories/record.repository';
import { RecordsService } from '../records/records.service';
import { TicketRepository } from '../tickets/repositories/ticket.repository';
import { TicketsService } from '../tickets/tickets.service';
import { CreateCommunityCommentDto } from './dto/create-community-comment.dto';
import {
  CreateCommunityPostDto,
  type CreateCommunityMediaDto,
} from './dto/create-community-post.dto';
import { ListCommunityPostsQueryDto } from './dto/list-community-posts-query.dto';
import { UpdateCommunityPostDto } from './dto/update-community-post.dto';
import {
  CommunityRepository,
  type CommunityCommentDetail,
  type CommunityPostDetail,
} from './repositories/community.repository';

export interface CommunityAuthorResponse {
  user_id: string;
  avatar: string | null;
  nickname: string;
}

export interface CommunityMediaResponse {
  media_id: string;
  media_type: CommunityPostDetail['media'][number]['mediaType'];
  object_key: string;
  thumbnail_key: string | null;
  watermark_required: true;
  width: number | null;
  height: number | null;
  size: number | null;
  mime_type: string | null;
  sort: number;
}

export interface CommunityPostResponse {
  post_id: string;
  author: CommunityAuthorResponse;
  source_type: CommunitySourceType;
  title: string | null;
  content: string | null;
  source_title_snapshot: string | null;
  source_subtitle_snapshot: string | null;
  place_name_snapshot: string | null;
  explorer_name_snapshot: string | null;
  completed_at_snapshot: Date | null;
  ticket_number_snapshot: string | null;
  badge_name_snapshot: string | null;
  visibility: CommunityVisibility;
  media: CommunityMediaResponse[];
  like_count: number;
  comment_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface CommunityPostPageResponse {
  items: CommunityPostResponse[];
  next_cursor: string | null;
}

export interface CommunityCommentResponse {
  comment_id: string;
  post_id: string;
  author: CommunityAuthorResponse;
  content: string;
  parent_comment_id: string | null;
  created_at: Date;
  updated_at: Date;
}

type CommunityMediaCreateInput = Prisma.CommunityMediaCreateWithoutPostInput;

@Injectable()
export class CommunityService {
  constructor(
    private readonly communityRepository: CommunityRepository,
    private readonly recordsService: RecordsService,
    private readonly recordRepository: RecordRepository,
    private readonly ticketsService: TicketsService,
    private readonly ticketRepository: TicketRepository,
    private readonly friendsService: FriendsService,
  ) {}

  async createPost(userId: string, dto: CreateCommunityPostDto): Promise<CommunityPostResponse> {
    this.assertSourceShape(dto);
    this.assertDirectMedia(dto);

    const postId = generatePublicId('post');
    const baseData: Prisma.CommunityPostCreateInput = {
      postId,
      author: { connect: { id: userId } },
      sourceType: dto.source_type,
      visibility: dto.visibility ?? CommunityVisibility.PRIVATE,
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.content !== undefined ? { content: dto.content } : {}),
    };

    const data = await this.resolveSourceData(userId, postId, dto, baseData);
    return this.toPostResponse(await this.communityRepository.createPost(data));
  }

  async listPosts(
    userId: string,
    query: ListCommunityPostsQueryDto,
  ): Promise<CommunityPostPageResponse> {
    const limit = query.limit ?? 20;
    const posts = await this.communityRepository.listVisibleForUser(userId, query.cursor, limit);
    const hasNext = posts.length > limit;
    const page = hasNext ? posts.slice(0, limit) : posts;
    return {
      items: page.map((post) => this.toPostResponse(post)),
      next_cursor: hasNext ? (page.at(-1)?.postId ?? null) : null,
    };
  }

  async listUserPosts(
    viewerUserId: string,
    authorUserId: string,
    query: ListCommunityPostsQueryDto,
  ): Promise<CommunityPostPageResponse> {
    const limit = query.limit ?? 20;
    const posts = await this.communityRepository.listVisibleForAuthor(
      viewerUserId,
      authorUserId,
      query.cursor,
      limit,
    );
    const hasNext = posts.length > limit;
    const page = hasNext ? posts.slice(0, limit) : posts;
    return {
      items: page.map((post) => this.toPostResponse(post)),
      next_cursor: hasNext ? (page.at(-1)?.postId ?? null) : null,
    };
  }

  async getPost(userId: string, postId: string): Promise<CommunityPostResponse> {
    return this.toPostResponse(await this.requireVisiblePost(userId, postId));
  }

  async updatePost(
    userId: string,
    postId: string,
    dto: UpdateCommunityPostDto,
  ): Promise<CommunityPostResponse> {
    const post = await this.requireActivePost(postId);
    if (post.authorUserId !== userId) {
      throw new ForbiddenException('只有帖子作者可以修改社区内容');
    }
    const data: Prisma.CommunityPostUpdateInput = {
      ...(dto.title !== undefined ? { title: dto.title || null } : {}),
      ...(dto.content !== undefined ? { content: dto.content || null } : {}),
      ...(dto.visibility !== undefined ? { visibility: dto.visibility } : {}),
    };
    if (Object.keys(data).length === 0) {
      throw new BadRequestException('请至少提交一个可修改字段');
    }
    return this.toPostResponse(await this.communityRepository.updatePost(post.id, data));
  }

  async deletePost(userId: string, postId: string): Promise<{ deleted: true }> {
    const post = await this.requireActivePost(postId);
    if (post.authorUserId !== userId) {
      throw new ForbiddenException('只有帖子作者可以删除社区内容');
    }
    await this.communityRepository.deletePost(post.id);
    return { deleted: true };
  }

  async likePost(userId: string, postId: string): Promise<{ liked: boolean }> {
    const post = await this.requireVisiblePost(userId, postId);
    const result = await this.communityRepository.like(post.id, userId);
    return { liked: result.count > 0 };
  }

  async unlikePost(userId: string, postId: string): Promise<{ unliked: boolean }> {
    const post = await this.requireVisiblePost(userId, postId);
    const result = await this.communityRepository.unlike(post.id, userId);
    return { unliked: result.count > 0 };
  }

  async createComment(
    userId: string,
    postId: string,
    dto: CreateCommunityCommentDto,
  ): Promise<CommunityCommentResponse> {
    const post = await this.requireVisiblePost(userId, postId);
    let parentCommentId: string | undefined;
    if (dto.parent_comment_id) {
      const parent = await this.communityRepository.findCommentByCommentId(dto.parent_comment_id);
      if (
        !parent ||
        parent.postId !== post.id ||
        parent.status !== CommunityCommentStatus.PUBLISHED ||
        parent.deletedAt ||
        parent.parentCommentId
      ) {
        throw new ConflictException('只能回复当前帖子的一级有效评论');
      }
      parentCommentId = parent.id;
    }

    const comment = await this.communityRepository.createComment({
      commentId: generatePublicId('comment'),
      post: { connect: { id: post.id } },
      author: { connect: { id: userId } },
      content: dto.content,
      ...(parentCommentId ? { parentComment: { connect: { id: parentCommentId } } } : {}),
    });
    return this.toCommentResponse(comment);
  }

  async listComments(userId: string, postId: string): Promise<CommunityCommentResponse[]> {
    const post = await this.requireVisiblePost(userId, postId);
    return (await this.communityRepository.listComments(post.id)).map((comment) =>
      this.toCommentResponse(comment),
    );
  }

  async deleteComment(userId: string, commentId: string): Promise<{ deleted: true }> {
    const comment = await this.communityRepository.findCommentByCommentId(commentId);
    if (!comment || comment.status !== CommunityCommentStatus.PUBLISHED || comment.deletedAt) {
      throw new NotFoundException('评论不存在或已删除');
    }
    const post = await this.requireVisiblePost(userId, comment.post.postId);
    if (comment.authorUserId !== userId && post.authorUserId !== userId) {
      throw new ForbiddenException('只有评论作者或帖子作者可以删除评论');
    }
    await this.communityRepository.deleteComment(comment.id);
    return { deleted: true };
  }

  async assertCanAccessPost(userId: string, postId: string): Promise<void> {
    await this.requireVisiblePost(userId, postId);
  }

  private async resolveSourceData(
    userId: string,
    postId: string,
    dto: CreateCommunityPostDto,
    baseData: Prisma.CommunityPostCreateInput,
  ): Promise<Prisma.CommunityPostCreateInput> {
    switch (dto.source_type) {
      case CommunitySourceType.RECORD:
        return this.resolveRecordSource(userId, postId, dto, baseData);
      case CommunitySourceType.TICKET:
        return this.resolveTicketSource(userId, dto, baseData);
      case CommunitySourceType.BADGE:
        return this.resolveBadgeSource(userId, dto, baseData);
      case CommunitySourceType.SERIES:
        return this.resolveSeriesSource(dto, baseData);
      case CommunitySourceType.DIRECT:
        return this.resolveDirectSource(dto, baseData);
    }
  }

  private async resolveRecordSource(
    userId: string,
    postId: string,
    dto: CreateCommunityPostDto,
    baseData: Prisma.CommunityPostCreateInput,
  ): Promise<Prisma.CommunityPostCreateInput> {
    const sourceRecordId = dto.source_record_id as string;
    await this.recordsService.getRecord(userId, sourceRecordId);
    const record = await this.recordRepository.findActiveByRecordId(sourceRecordId);
    if (!record) {
      throw new NotFoundException('探索记录不存在或已删除');
    }

    return {
      ...baseData,
      title: dto.title ?? record.title,
      sourceRecord: { connect: { id: record.id } },
      sourceTitleSnapshot: record.title,
      placeNameSnapshot: record.place.name,
      explorerNameSnapshot: record.explorer.name,
      completedAtSnapshot: record.completedDate,
      media: {
        create: record.media.map((media) => this.copyRecordMedia(postId, media)),
      },
    };
  }

  private async resolveTicketSource(
    userId: string,
    dto: CreateCommunityPostDto,
    baseData: Prisma.CommunityPostCreateInput,
  ): Promise<Prisma.CommunityPostCreateInput> {
    const sourceTicketId = dto.source_ticket_id as string;
    await this.ticketsService.getTicket(userId, sourceTicketId);
    const ticket = await this.ticketRepository.findActiveByTicketId(sourceTicketId);
    if (!ticket) {
      throw new NotFoundException('数字票根不存在或已删除');
    }
    return {
      ...baseData,
      title: dto.title ?? ticket.title,
      sourceTicket: { connect: { id: ticket.id } },
      sourceTitleSnapshot: ticket.title,
      sourceSubtitleSnapshot: ticket.subtitle,
      placeNameSnapshot: ticket.place.name,
      explorerNameSnapshot: ticket.explorer.name,
      completedAtSnapshot: ticket.completedAt,
      ticketNumberSnapshot: ticket.ticketNumber,
    };
  }

  private async resolveBadgeSource(
    userId: string,
    dto: CreateCommunityPostDto,
    baseData: Prisma.CommunityPostCreateInput,
  ): Promise<Prisma.CommunityPostCreateInput> {
    const source = await this.communityRepository.findUserBadgeSource(
      userId,
      dto.source_badge_id as string,
    );
    if (!source) {
      throw new NotFoundException('可发布的个人徽章不存在');
    }
    return {
      ...baseData,
      title: dto.title ?? source.badge.name,
      sourceBadge: { connect: { id: source.badgeId } },
      sourceTitleSnapshot: source.badge.name,
      explorerNameSnapshot: source.explorer.name,
      badgeNameSnapshot: source.badge.name,
    };
  }

  private async resolveSeriesSource(
    dto: CreateCommunityPostDto,
    baseData: Prisma.CommunityPostCreateInput,
  ): Promise<Prisma.CommunityPostCreateInput> {
    const source = await this.communityRepository.findPublishedSeriesSource(
      dto.source_series_id as string,
    );
    if (!source) {
      throw new NotFoundException('可发布的探索系列不存在或未发布');
    }
    return {
      ...baseData,
      title: dto.title ?? source.name,
      sourceSeries: { connect: { id: source.id } },
      sourceTitleSnapshot: source.name,
      sourceSubtitleSnapshot: source.subtitle,
    };
  }

  private resolveDirectSource(
    dto: CreateCommunityPostDto,
    baseData: Prisma.CommunityPostCreateInput,
  ): Prisma.CommunityPostCreateInput {
    return {
      ...baseData,
      media: dto.media?.length
        ? { create: dto.media.map((media) => this.toDirectMedia(media)) }
        : undefined,
    };
  }

  private copyRecordMedia(
    postId: string,
    media: Awaited<ReturnType<RecordRepository['findActiveByRecordId']>> extends infer T
      ? T extends { media: Array<infer M> }
        ? M
        : never
      : never,
  ): CommunityMediaCreateInput {
    const mediaId = generatePublicId('cmedia');
    return {
      mediaId,
      mediaType: media.mediaType,
      sourceRecordMedia: { connect: { id: media.id } },
      objectKey: this.buildCommunityObjectKey(postId, mediaId, media.objectKey),
      ...(media.thumbnailKey
        ? {
            thumbnailKey: this.buildCommunityObjectKey(
              postId,
              mediaId,
              media.thumbnailKey,
              'thumb',
            ),
          }
        : {}),
      watermarkRequired: true,
      ...(media.width !== null ? { width: media.width } : {}),
      ...(media.height !== null ? { height: media.height } : {}),
      ...(media.size !== null ? { size: media.size } : {}),
      ...(media.mimeType !== null ? { mimeType: media.mimeType } : {}),
      sort: media.sort,
    };
  }

  private toDirectMedia(media: CreateCommunityMediaDto): CommunityMediaCreateInput {
    return {
      mediaId: generatePublicId('cmedia'),
      mediaType: media.media_type,
      objectKey: media.object_key.trim(),
      ...(media.thumbnail_key ? { thumbnailKey: media.thumbnail_key.trim() } : {}),
      watermarkRequired: true,
      ...(media.width !== undefined ? { width: media.width } : {}),
      ...(media.height !== undefined ? { height: media.height } : {}),
      ...(media.size !== undefined ? { size: media.size } : {}),
      ...(media.mime_type ? { mimeType: media.mime_type.trim() } : {}),
      sort: media.sort,
    };
  }

  private async requireActivePost(postId: string): Promise<CommunityPostDetail> {
    const post = await this.communityRepository.findPostByPostId(postId);
    if (!post || post.status !== CommunityPostStatus.PUBLISHED || post.deletedAt) {
      throw new NotFoundException('社区帖子不存在或已删除');
    }
    return post;
  }

  private async requireVisiblePost(userId: string, postId: string): Promise<CommunityPostDetail> {
    const post = await this.requireActivePost(postId);
    if (await this.friendsService.isBlocked(userId, post.authorUserId)) {
      throw new ForbiddenException('双方存在拉黑关系，不能查看或互动');
    }
    if (post.authorUserId === userId || post.visibility === CommunityVisibility.PUBLIC) {
      return post;
    }
    if (
      post.visibility === CommunityVisibility.FRIENDS &&
      (await this.friendsService.isFriend(userId, post.authorUserId))
    ) {
      return post;
    }
    throw new ForbiddenException('无权查看该社区帖子');
  }

  private assertSourceShape(dto: CreateCommunityPostDto): void {
    const sources = [
      dto.source_record_id,
      dto.source_ticket_id,
      dto.source_badge_id,
      dto.source_series_id,
    ].filter((value): value is string => Boolean(value));
    const expectedByType: Record<CommunitySourceType, string | undefined> = {
      [CommunitySourceType.RECORD]: dto.source_record_id,
      [CommunitySourceType.TICKET]: dto.source_ticket_id,
      [CommunitySourceType.BADGE]: dto.source_badge_id,
      [CommunitySourceType.SERIES]: dto.source_series_id,
      [CommunitySourceType.DIRECT]: undefined,
    };
    if (!expectedByType[dto.source_type] || sources.length !== 1) {
      if (dto.source_type === CommunitySourceType.DIRECT && sources.length === 0) {
        if (!dto.title && !dto.content && !dto.media?.length) {
          throw new BadRequestException('直接发布至少需要标题、正文或媒体');
        }
        return;
      }
      throw new BadRequestException('来源类型与来源标识必须一一对应');
    }
  }

  private assertDirectMedia(dto: CreateCommunityPostDto): void {
    const sorts = new Set<number>();
    for (const media of dto.media ?? []) {
      if (sorts.has(media.sort)) {
        throw new ConflictException('媒体排序值不能重复');
      }
      sorts.add(media.sort);
      this.assertCommunityObjectKey(media.object_key, 'object_key');
      if (media.thumbnail_key) {
        this.assertCommunityObjectKey(media.thumbnail_key, 'thumbnail_key');
      }
    }
    if (dto.source_type !== CommunitySourceType.DIRECT && dto.media?.length) {
      throw new BadRequestException('来源发布的媒体由服务端创建社区副本，不能附加原始媒体');
    }
  }

  private assertCommunityObjectKey(value: string, field: string): void {
    const key = value.trim();
    if (
      !key ||
      !key.startsWith('community/') ||
      key.startsWith('/') ||
      key.startsWith('~') ||
      key.includes('\\') ||
      key.includes('..') ||
      /^[a-z][a-z0-9+.-]*:/i.test(key)
    ) {
      throw new ConflictException(
        `${field} 必须是以 community/ 开头的安全 COS object_key，不能使用本机路径或 URL`,
      );
    }
  }

  private buildCommunityObjectKey(
    postId: string,
    mediaId: string,
    sourceObjectKey: string,
    variant?: 'thumb',
  ): string {
    const filename = sourceObjectKey.split('/').at(-1) ?? '';
    const extension = filename.match(/\.[A-Za-z0-9]{1,16}$/)?.[0] ?? '';
    return `community/${postId}/${mediaId}${variant ? `-${variant}` : ''}${extension}`;
  }

  private toPostResponse(post: CommunityPostDetail): CommunityPostResponse {
    return {
      post_id: post.postId,
      author: this.toAuthorResponse(post.author),
      source_type: post.sourceType,
      title: post.title,
      content: post.content,
      source_title_snapshot: post.sourceTitleSnapshot,
      source_subtitle_snapshot: post.sourceSubtitleSnapshot,
      place_name_snapshot: post.placeNameSnapshot,
      explorer_name_snapshot: post.explorerNameSnapshot,
      completed_at_snapshot: post.completedAtSnapshot,
      ticket_number_snapshot: post.ticketNumberSnapshot,
      badge_name_snapshot: post.badgeNameSnapshot,
      visibility: post.visibility,
      media: post.media.map((media) => ({
        media_id: media.mediaId,
        media_type: media.mediaType,
        object_key: media.objectKey,
        thumbnail_key: media.thumbnailKey,
        watermark_required: true,
        width: media.width,
        height: media.height,
        size: media.size,
        mime_type: media.mimeType,
        sort: media.sort,
      })),
      like_count: post._count.likes,
      comment_count: post._count.comments,
      created_at: post.createdAt,
      updated_at: post.updatedAt,
    };
  }

  private toCommentResponse(comment: CommunityCommentDetail): CommunityCommentResponse {
    return {
      comment_id: comment.commentId,
      post_id: comment.post.postId,
      author: this.toAuthorResponse(comment.author),
      content: comment.content,
      parent_comment_id: comment.parentComment?.commentId ?? null,
      created_at: comment.createdAt,
      updated_at: comment.updatedAt,
    };
  }

  private toAuthorResponse(author: CommunityPostDetail['author']): CommunityAuthorResponse {
    return {
      user_id: author.userId,
      avatar: author.avatar,
      nickname: author.nickname,
    };
  }
}
