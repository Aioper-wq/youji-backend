-- CreateEnum
CREATE TYPE "MediaPurpose" AS ENUM ('RECORD', 'COMMUNITY', 'CHAT', 'AVATAR');

-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('PENDING', 'UPLOADED', 'PROCESSING', 'READY', 'FAILED', 'DELETED');

-- AlterEnum
ALTER TYPE "CommunityPostStatus" ADD VALUE 'PROCESSING';

-- AlterTable
ALTER TABLE "community_media" ADD COLUMN "media_asset_id" UUID;
ALTER TABLE "messages" ADD COLUMN "media_asset_id" UUID;
ALTER TABLE "record_media" ADD COLUMN "media_asset_id" UUID;
ALTER TABLE "users" ADD COLUMN "avatar_media_asset_id" UUID;

-- CreateTable
CREATE TABLE "media_assets" (
    "id" UUID NOT NULL,
    "media_id" VARCHAR(32) NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "purpose" "MediaPurpose" NOT NULL,
    "target_id" VARCHAR(64),
    "status" "MediaStatus" NOT NULL DEFAULT 'PENDING',
    "object_key" VARCHAR(1024) NOT NULL,
    "thumbnail_key" VARCHAR(1024),
    "requested_mime_type" VARCHAR(255) NOT NULL,
    "expected_size" INTEGER NOT NULL,
    "mime_type" VARCHAR(255),
    "size" INTEGER,
    "width" INTEGER,
    "height" INTEGER,
    "hash" VARCHAR(128),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_media_id_key" ON "media_assets"("media_id");
CREATE UNIQUE INDEX "media_assets_object_key_key" ON "media_assets"("object_key");
CREATE INDEX "media_assets_owner_user_id_purpose_status_deleted_at_idx" ON "media_assets"("owner_user_id", "purpose", "status", "deleted_at");
CREATE INDEX "media_assets_purpose_target_id_status_deleted_at_idx" ON "media_assets"("purpose", "target_id", "status", "deleted_at");
CREATE INDEX "media_assets_status_expires_at_idx" ON "media_assets"("status", "expires_at");
CREATE UNIQUE INDEX "community_media_media_asset_id_key" ON "community_media"("media_asset_id");
CREATE INDEX "messages_media_asset_id_idx" ON "messages"("media_asset_id");
CREATE UNIQUE INDEX "record_media_media_asset_id_key" ON "record_media"("media_asset_id");
CREATE UNIQUE INDEX "users_avatar_media_asset_id_key" ON "users"("avatar_media_asset_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_avatar_media_asset_id_fkey" FOREIGN KEY ("avatar_media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "record_media" ADD CONSTRAINT "record_media_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "community_media" ADD CONSTRAINT "community_media_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "messages" ADD CONSTRAINT "messages_media_asset_id_fkey" FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
