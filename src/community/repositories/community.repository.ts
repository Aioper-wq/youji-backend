import { Injectable } from '@nestjs/common';
import {
  CommunityCommentStatus,
  CommunityPostStatus,
  CommunityVisibility,
  ExplorationSeriesStatus,
  Prisma,
} from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const authorSelect = {
  id: true,
  userId: true,
  avatar: true,
  nickname: true,
} satisfies Prisma.UserSelect;

export const communityPostInclude = {
  author: { select: authorSelect },
  media: { where: { deletedAt: null }, orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }] },
  _count: {
    select: {
      likes: true,
      comments: { where: { status: CommunityCommentStatus.PUBLISHED, deletedAt: null } },
    },
  },
} satisfies Prisma.CommunityPostInclude;

const commentInclude = {
  author: { select: authorSelect },
  parentComment: { select: { id: true, commentId: true, parentCommentId: true, postId: true } },
  post: { select: { id: true, authorUserId: true, postId: true } },
} satisfies Prisma.CommunityCommentInclude;

export type CommunityPostDetail = Prisma.CommunityPostGetPayload<{
  include: typeof communityPostInclude;
}>;
export type CommunityCommentDetail = Prisma.CommunityCommentGetPayload<{
  include: typeof commentInclude;
}>;

@Injectable()
export class CommunityRepository {
  constructor(private readonly prisma: PrismaService) {}

  findPostByPostId(postId: string): Promise<CommunityPostDetail | null> {
    return this.prisma.communityPost.findUnique({
      where: { postId },
      include: communityPostInclude,
    });
  }

  listVisibleForUser(userId: string, cursor: string | undefined, limit: number) {
    return this.prisma.communityPost.findMany({
      where: this.visibleWhere(userId),
      ...(cursor ? { cursor: { postId: cursor }, skip: 1 } : {}),
      take: limit + 1,
      include: communityPostInclude,
      orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
    });
  }

  listVisibleForAuthor(
    viewerUserId: string,
    authorUserId: string,
    cursor: string | undefined,
    limit: number,
  ) {
    return this.prisma.communityPost.findMany({
      where: { ...this.visibleWhere(viewerUserId), authorUserId },
      ...(cursor ? { cursor: { postId: cursor }, skip: 1 } : {}),
      take: limit + 1,
      include: communityPostInclude,
      orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }],
    });
  }

  countVisibleForAuthor(viewerUserId: string, authorUserId: string) {
    return this.prisma.communityPost.count({
      where: { ...this.visibleWhere(viewerUserId), authorUserId },
    });
  }

  countPublicForAuthor(authorUserId: string) {
    return this.prisma.communityPost.count({
      where: {
        authorUserId,
        visibility: CommunityVisibility.PUBLIC,
        status: CommunityPostStatus.PUBLISHED,
        deletedAt: null,
      },
    });
  }

  createPost(data: Prisma.CommunityPostCreateInput): Promise<CommunityPostDetail> {
    return this.prisma.communityPost.create({ data, include: communityPostInclude });
  }

  updatePost(id: string, data: Prisma.CommunityPostUpdateInput): Promise<CommunityPostDetail> {
    return this.prisma.communityPost.update({ where: { id }, data, include: communityPostInclude });
  }

  async deletePost(id: string): Promise<void> {
    const deletedAt = new Date();
    await this.prisma.$transaction([
      this.prisma.communityPost.update({
        where: { id },
        data: { status: CommunityPostStatus.DELETED, deletedAt },
      }),
      this.prisma.communityMedia.updateMany({
        where: { postId: id, deletedAt: null },
        data: { deletedAt },
      }),
    ]);
  }

  findUserBadgeSource(userId: string, userBadgeId: string) {
    return this.prisma.userBadge.findFirst({
      where: { userId, userBadgeId },
      include: {
        badge: true,
        explorer: { select: { id: true, name: true } },
      },
    });
  }

  findPublishedSeriesSource(seriesId: string) {
    return this.prisma.explorationSeries.findFirst({
      where: { seriesId, status: ExplorationSeriesStatus.PUBLISHED, deletedAt: null },
    });
  }

  findCommentByCommentId(commentId: string): Promise<CommunityCommentDetail | null> {
    return this.prisma.communityComment.findUnique({
      where: { commentId },
      include: commentInclude,
    });
  }

  listComments(postId: string): Promise<CommunityCommentDetail[]> {
    return this.prisma.communityComment.findMany({
      where: { postId, status: CommunityCommentStatus.PUBLISHED, deletedAt: null },
      include: commentInclude,
      orderBy: [{ createdAt: 'asc' }, { commentId: 'asc' }],
    });
  }

  createComment(data: Prisma.CommunityCommentCreateInput): Promise<CommunityCommentDetail> {
    return this.prisma.communityComment.create({ data, include: commentInclude });
  }

  async deleteComment(id: string): Promise<void> {
    const deletedAt = new Date();
    await this.prisma.communityComment.updateMany({
      where: { OR: [{ id }, { parentCommentId: id }], deletedAt: null },
      data: { status: CommunityCommentStatus.DELETED, deletedAt },
    });
  }

  like(postId: string, userId: string) {
    return this.prisma.communityLike.createMany({ data: { postId, userId }, skipDuplicates: true });
  }

  unlike(postId: string, userId: string) {
    return this.prisma.communityLike.deleteMany({ where: { postId, userId } });
  }

  private visibleWhere(userId: string): Prisma.CommunityPostWhereInput {
    return {
      status: CommunityPostStatus.PUBLISHED,
      deletedAt: null,
      NOT: [
        { author: { is: { blocksInitiated: { some: { blockedUserId: userId } } } } },
        { author: { is: { blockedBy: { some: { blockerUserId: userId } } } } },
      ],
      OR: [
        { visibility: CommunityVisibility.PUBLIC },
        { authorUserId: userId },
        {
          visibility: CommunityVisibility.FRIENDS,
          author: {
            is: {
              OR: [
                { friendshipsAsUser: { some: { friendUserId: userId } } },
                { friendshipsAsFriend: { some: { userId } } },
              ],
            },
          },
        },
      ],
    };
  }
}
