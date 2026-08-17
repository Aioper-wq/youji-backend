import { ForbiddenException } from '@nestjs/common';
import {
  CommunityCommentStatus,
  CommunityPostStatus,
  CommunitySourceType,
  CommunityVisibility,
  RecordMediaType,
} from '@prisma/client';

import { CommunityService } from '../src/community/community.service';
import type {
  CommunityRepository,
  CommunityPostDetail,
} from '../src/community/repositories/community.repository';
import type { FriendsService } from '../src/friends/friends.service';
import type { RecordRepository } from '../src/records/repositories/record.repository';
import type { RecordsService } from '../src/records/records.service';
import type { TicketRepository } from '../src/tickets/repositories/ticket.repository';
import type { TicketsService } from '../src/tickets/tickets.service';

const authorId = '0e384cb5-8018-446d-9baa-1c2031d714b2';
const viewerId = '1e384cb5-8018-446d-9baa-1c2031d714b2';

const postDetail = (overrides: Record<string, unknown> = {}): CommunityPostDetail =>
  ({
    id: 'b9b90b47-151c-45fa-9988-2b41cac051de',
    postId: 'post_1234567890ABCDEF1234',
    authorUserId: authorId,
    sourceType: CommunitySourceType.RECORD,
    sourceRecordId: 'a9b90b47-151c-45fa-9988-2b41cac051de',
    sourceTicketId: null,
    sourceBadgeId: null,
    sourceSeriesId: null,
    title: '湖北省博物馆探索',
    content: '原始分享内容',
    sourceTitleSnapshot: '湖北省博物馆探索',
    sourceSubtitleSnapshot: null,
    placeNameSnapshot: '湖北省博物馆',
    explorerNameSnapshot: '小鹿',
    completedAtSnapshot: new Date('2026-08-17T00:00:00.000Z'),
    ticketNumberSnapshot: null,
    badgeNameSnapshot: null,
    visibility: CommunityVisibility.PRIVATE,
    status: CommunityPostStatus.PUBLISHED,
    hiddenReason: null,
    createdAt: new Date('2026-08-17T00:00:00.000Z'),
    updatedAt: new Date('2026-08-17T00:00:00.000Z'),
    deletedAt: null,
    author: { id: authorId, userId: 'YJAUTHOR', avatar: null, nickname: '作者' },
    media: [],
    _count: { likes: 0, comments: 0 },
    ...overrides,
  }) as unknown as CommunityPostDetail;

describe('CommunityService', () => {
  const communityRepository = {
    createPost: jest.fn(),
    findPostByPostId: jest.fn(),
    listVisibleForUser: jest.fn(),
    listVisibleForAuthor: jest.fn(),
    updatePost: jest.fn(),
    deletePost: jest.fn(),
    like: jest.fn(),
    unlike: jest.fn(),
    findCommentByCommentId: jest.fn(),
    createComment: jest.fn(),
    listComments: jest.fn(),
    findUserBadgeSource: jest.fn(),
    findPublishedSeriesSource: jest.fn(),
  } as unknown as CommunityRepository;
  const recordsService = { getRecord: jest.fn() } as unknown as RecordsService;
  const recordRepository = { findActiveByRecordId: jest.fn() } as unknown as RecordRepository;
  const ticketsService = { getTicket: jest.fn() } as unknown as TicketsService;
  const ticketRepository = { findActiveByTicketId: jest.fn() } as unknown as TicketRepository;
  const friendsService = { isBlocked: jest.fn(), isFriend: jest.fn() } as unknown as FriendsService;
  let service: CommunityService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CommunityService(
      communityRepository,
      recordsService,
      recordRepository,
      ticketsService,
      ticketRepository,
      friendsService,
    );
    jest.mocked(friendsService.isBlocked).mockResolvedValue(false);
    jest.mocked(friendsService.isFriend).mockResolvedValue(false);
  });

  it('creates a Record community snapshot with independent community media keys', async () => {
    jest.mocked(recordsService.getRecord).mockResolvedValue({} as never);
    jest.mocked(recordRepository.findActiveByRecordId).mockResolvedValue({
      id: 'a9b90b47-151c-45fa-9988-2b41cac051de',
      title: '湖北省博物馆探索',
      completedDate: new Date('2026-08-17T00:00:00.000Z'),
      place: { name: '湖北省博物馆' },
      explorer: { name: '小鹿' },
      media: [
        {
          id: 'c9b90b47-151c-45fa-9988-2b41cac051de',
          mediaType: RecordMediaType.IMAGE,
          objectKey: 'records/private/photo.jpg',
          thumbnailKey: 'records/private/photo-thumb.jpg',
          width: 1200,
          height: 800,
          size: 1000,
          mimeType: 'image/jpeg',
          sort: 0,
        },
      ],
    } as never);
    jest.mocked(communityRepository.createPost).mockResolvedValue(postDetail());

    await service.createPost(authorId, {
      source_type: CommunitySourceType.RECORD,
      source_record_id: 'record_1234567890ABCDEF',
      visibility: CommunityVisibility.PUBLIC,
    });

    expect(recordsService.getRecord).toHaveBeenCalledWith(authorId, 'record_1234567890ABCDEF');
    const data = jest.mocked(communityRepository.createPost).mock.calls[0]?.[0];
    expect(data).toEqual(
      expect.objectContaining({
        sourceTitleSnapshot: '湖北省博物馆探索',
        placeNameSnapshot: '湖北省博物馆',
        explorerNameSnapshot: '小鹿',
      }),
    );
    if (!data?.media || !('create' in data.media)) {
      throw new Error('Record publication should create community media');
    }
    const media = Array.isArray(data.media.create) ? data.media.create[0] : data.media.create;
    expect(media?.objectKey).toMatch(/^community\/post_[A-F0-9]+\/cmedia_[A-F0-9]+\.jpg$/);
    expect(media?.thumbnailKey).toMatch(/^community\/post_[A-F0-9]+\/cmedia_[A-F0-9]+-thumb\.jpg$/);
    expect(media?.watermarkRequired).toBe(true);
  });

  it('never allows source media supplied by a Record publication request', async () => {
    await expect(
      service.createPost(authorId, {
        source_type: CommunitySourceType.RECORD,
        source_record_id: 'record_1234567890ABCDEF',
        media: [
          { media_type: RecordMediaType.IMAGE, object_key: 'community/post/new.jpg', sort: 0 },
        ],
      }),
    ).rejects.toThrow('来源发布的媒体由服务端创建社区副本');
    expect(recordRepository.findActiveByRecordId).not.toHaveBeenCalled();
  });

  it('allows a public post, a friend post for a friend, and rejects private access', async () => {
    jest
      .mocked(communityRepository.findPostByPostId)
      .mockResolvedValueOnce(postDetail({ visibility: CommunityVisibility.PUBLIC }))
      .mockResolvedValueOnce(postDetail({ visibility: CommunityVisibility.FRIENDS }))
      .mockResolvedValueOnce(postDetail({ visibility: CommunityVisibility.PRIVATE }));
    jest.mocked(friendsService.isFriend).mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(service.getPost(viewerId, 'post-public')).resolves.toMatchObject({
      post_id: 'post_1234567890ABCDEF1234',
    });
    await expect(service.getPost(viewerId, 'post-friends')).resolves.toMatchObject({
      post_id: 'post_1234567890ABCDEF1234',
    });
    await expect(service.getPost(viewerId, 'post-private')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects blocked users before they can like a post', async () => {
    jest
      .mocked(communityRepository.findPostByPostId)
      .mockResolvedValue(postDetail({ visibility: CommunityVisibility.PUBLIC }));
    jest.mocked(friendsService.isBlocked).mockResolvedValue(true);

    await expect(service.likePost(viewerId, 'post_1234567890ABCDEF1234')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(communityRepository.like).not.toHaveBeenCalled();
  });

  it('uses database uniqueness results for like and unlike idempotency', async () => {
    jest
      .mocked(communityRepository.findPostByPostId)
      .mockResolvedValue(postDetail({ visibility: CommunityVisibility.PUBLIC }));
    jest.mocked(communityRepository.like).mockResolvedValue({ count: 1 });
    jest.mocked(communityRepository.unlike).mockResolvedValue({ count: 0 });

    await expect(service.likePost(viewerId, 'post_1234567890ABCDEF1234')).resolves.toEqual({
      liked: true,
    });
    await expect(service.unlikePost(viewerId, 'post_1234567890ABCDEF1234')).resolves.toEqual({
      unliked: false,
    });
  });

  it('only changes community fields when editing and only soft-deletes the community post', async () => {
    jest.mocked(communityRepository.findPostByPostId).mockResolvedValue(postDetail());
    jest
      .mocked(communityRepository.updatePost)
      .mockResolvedValue(
        postDetail({ content: '新的社区正文', visibility: CommunityVisibility.FRIENDS }),
      );

    await service.updatePost(authorId, 'post_1234567890ABCDEF1234', {
      content: '新的社区正文',
      visibility: CommunityVisibility.FRIENDS,
    });
    await service.deletePost(authorId, 'post_1234567890ABCDEF1234');

    expect(communityRepository.updatePost).toHaveBeenCalledWith(
      'b9b90b47-151c-45fa-9988-2b41cac051de',
      { content: '新的社区正文', visibility: CommunityVisibility.FRIENDS },
    );
    expect(communityRepository.deletePost).toHaveBeenCalledWith(
      'b9b90b47-151c-45fa-9988-2b41cac051de',
    );
    expect(recordRepository.findActiveByRecordId).not.toHaveBeenCalled();
    expect(ticketRepository.findActiveByTicketId).not.toHaveBeenCalled();
  });

  it('allows one reply level and rejects replies to replies', async () => {
    jest
      .mocked(communityRepository.findPostByPostId)
      .mockResolvedValue(postDetail({ visibility: CommunityVisibility.PUBLIC }));
    jest.mocked(communityRepository.findCommentByCommentId).mockResolvedValue({
      id: 'd9b90b47-151c-45fa-9988-2b41cac051de',
      postId: 'b9b90b47-151c-45fa-9988-2b41cac051de',
      authorUserId: authorId,
      parentCommentId: 'e9b90b47-151c-45fa-9988-2b41cac051de',
      status: CommunityCommentStatus.PUBLISHED,
      deletedAt: null,
    } as never);

    await expect(
      service.createComment(viewerId, 'post_1234567890ABCDEF1234', {
        content: '不能继续嵌套',
        parent_comment_id: 'comment_1234567890ABCDEF',
      }),
    ).rejects.toThrow('只能回复当前帖子的一级有效评论');
    expect(communityRepository.createComment).not.toHaveBeenCalled();
  });
});
