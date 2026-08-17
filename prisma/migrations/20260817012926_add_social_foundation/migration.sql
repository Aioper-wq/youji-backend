-- CreateEnum
CREATE TYPE "CommunitySourceType" AS ENUM ('RECORD', 'TICKET', 'BADGE', 'SERIES', 'DIRECT');

-- CreateEnum
CREATE TYPE "CommunityVisibility" AS ENUM ('PUBLIC', 'FRIENDS', 'PRIVATE');

-- CreateEnum
CREATE TYPE "CommunityPostStatus" AS ENUM ('PUBLISHED', 'HIDDEN', 'DELETED');

-- CreateEnum
CREATE TYPE "FriendRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommunityCommentStatus" AS ENUM ('PUBLISHED', 'HIDDEN', 'DELETED');

-- CreateEnum
CREATE TYPE "FavoriteTargetType" AS ENUM ('TASK', 'PLACE', 'SERIES', 'POST');

-- CreateTable
CREATE TABLE "community_posts" (
    "id" UUID NOT NULL,
    "post_id" VARCHAR(32) NOT NULL,
    "author_user_id" UUID NOT NULL,
    "source_type" "CommunitySourceType" NOT NULL,
    "source_record_id" UUID,
    "source_ticket_id" UUID,
    "source_badge_id" UUID,
    "source_series_id" UUID,
    "title" VARCHAR(160),
    "content" VARCHAR(4000),
    "source_title_snapshot" VARCHAR(160),
    "source_subtitle_snapshot" VARCHAR(200),
    "place_name_snapshot" VARCHAR(160),
    "explorer_name_snapshot" VARCHAR(64),
    "completed_at_snapshot" TIMESTAMPTZ(6),
    "ticket_number_snapshot" VARCHAR(64),
    "badge_name_snapshot" VARCHAR(120),
    "visibility" "CommunityVisibility" NOT NULL DEFAULT 'PRIVATE',
    "status" "CommunityPostStatus" NOT NULL DEFAULT 'PUBLISHED',
    "hidden_reason" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "community_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_media" (
    "id" UUID NOT NULL,
    "media_id" VARCHAR(32) NOT NULL,
    "post_id" UUID NOT NULL,
    "media_type" "RecordMediaType" NOT NULL,
    "source_record_media_id" UUID,
    "object_key" VARCHAR(1024) NOT NULL,
    "thumbnail_key" VARCHAR(1024),
    "watermark_required" BOOLEAN NOT NULL DEFAULT true,
    "width" INTEGER,
    "height" INTEGER,
    "size" INTEGER,
    "mime_type" VARCHAR(255),
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "community_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_likes" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_likes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_comments" (
    "id" UUID NOT NULL,
    "comment_id" VARCHAR(32) NOT NULL,
    "post_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "content" VARCHAR(2000) NOT NULL,
    "parent_comment_id" UUID,
    "status" "CommunityCommentStatus" NOT NULL DEFAULT 'PUBLISHED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "community_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friend_requests" (
    "id" UUID NOT NULL,
    "request_id" VARCHAR(32) NOT NULL,
    "sender_user_id" UUID NOT NULL,
    "receiver_user_id" UUID NOT NULL,
    "status" "FriendRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "friend_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "friends" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "friend_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "friends_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "blocks" (
    "id" UUID NOT NULL,
    "blocker_user_id" UUID NOT NULL,
    "blocked_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "blocks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "favorites" (
    "id" UUID NOT NULL,
    "favorite_id" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "target_type" "FavoriteTargetType" NOT NULL,
    "target_id" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "post_id" UUID,
    "task_id" UUID,
    "place_id" UUID,
    "series_id" UUID,

    CONSTRAINT "favorites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "community_posts_post_id_key" ON "community_posts"("post_id");

-- CreateIndex
CREATE INDEX "community_posts_author_user_id_status_created_at_idx" ON "community_posts"("author_user_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "community_posts_visibility_status_created_at_idx" ON "community_posts"("visibility", "status", "created_at");

-- CreateIndex
CREATE INDEX "community_posts_source_record_id_idx" ON "community_posts"("source_record_id");

-- CreateIndex
CREATE INDEX "community_posts_source_ticket_id_idx" ON "community_posts"("source_ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "community_media_media_id_key" ON "community_media"("media_id");

-- CreateIndex
CREATE INDEX "community_media_post_id_sort_deleted_at_idx" ON "community_media"("post_id", "sort", "deleted_at");

-- CreateIndex
CREATE INDEX "community_media_source_record_media_id_idx" ON "community_media"("source_record_media_id");

-- CreateIndex
CREATE INDEX "community_likes_user_id_created_at_idx" ON "community_likes"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "community_likes_post_id_user_id_key" ON "community_likes"("post_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "community_comments_comment_id_key" ON "community_comments"("comment_id");

-- CreateIndex
CREATE INDEX "community_comments_post_id_status_created_at_idx" ON "community_comments"("post_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "community_comments_author_user_id_deleted_at_idx" ON "community_comments"("author_user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "community_comments_parent_comment_id_idx" ON "community_comments"("parent_comment_id");

-- CreateIndex
CREATE UNIQUE INDEX "friend_requests_request_id_key" ON "friend_requests"("request_id");

-- CreateIndex
CREATE INDEX "friend_requests_receiver_user_id_status_created_at_idx" ON "friend_requests"("receiver_user_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "friend_requests_sender_user_id_status_created_at_idx" ON "friend_requests"("sender_user_id", "status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "friend_requests_sender_user_id_receiver_user_id_key" ON "friend_requests"("sender_user_id", "receiver_user_id");

-- CreateIndex
CREATE INDEX "friends_friend_user_id_created_at_idx" ON "friends"("friend_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "friends_user_id_friend_user_id_key" ON "friends"("user_id", "friend_user_id");

-- CreateIndex
CREATE INDEX "blocks_blocked_user_id_created_at_idx" ON "blocks"("blocked_user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "blocks_blocker_user_id_blocked_user_id_key" ON "blocks"("blocker_user_id", "blocked_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "favorites_favorite_id_key" ON "favorites"("favorite_id");

-- CreateIndex
CREATE INDEX "favorites_user_id_created_at_idx" ON "favorites"("user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "favorites_user_id_target_type_target_id_key" ON "favorites"("user_id", "target_type", "target_id");

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_source_record_id_fkey" FOREIGN KEY ("source_record_id") REFERENCES "records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_source_ticket_id_fkey" FOREIGN KEY ("source_ticket_id") REFERENCES "ticket_stubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_source_badge_id_fkey" FOREIGN KEY ("source_badge_id") REFERENCES "badges"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_source_series_id_fkey" FOREIGN KEY ("source_series_id") REFERENCES "exploration_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_media" ADD CONSTRAINT "community_media_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_media" ADD CONSTRAINT "community_media_source_record_media_id_fkey" FOREIGN KEY ("source_record_media_id") REFERENCES "record_media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_likes" ADD CONSTRAINT "community_likes_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_likes" ADD CONSTRAINT "community_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_comments" ADD CONSTRAINT "community_comments_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_comments" ADD CONSTRAINT "community_comments_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_comments" ADD CONSTRAINT "community_comments_parent_comment_id_fkey" FOREIGN KEY ("parent_comment_id") REFERENCES "community_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friend_requests" ADD CONSTRAINT "friend_requests_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friend_requests" ADD CONSTRAINT "friend_requests_receiver_user_id_fkey" FOREIGN KEY ("receiver_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friends" ADD CONSTRAINT "friends_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "friends" ADD CONSTRAINT "friends_friend_user_id_fkey" FOREIGN KEY ("friend_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocker_user_id_fkey" FOREIGN KEY ("blocker_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_blocked_user_id_fkey" FOREIGN KEY ("blocked_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "community_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorites" ADD CONSTRAINT "favorites_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "exploration_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;
