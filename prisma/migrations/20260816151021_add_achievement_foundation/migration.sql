-- CreateEnum
CREATE TYPE "RecordMediaType" AS ENUM ('IMAGE', 'VIDEO', 'AUDIO');

-- CreateEnum
CREATE TYPE "TicketStyle" AS ENUM ('DEFAULT', 'MUSEUM', 'SCIENCE', 'CULTURE', 'NATURE', 'MOUNTAIN', 'CITY', 'TRAVEL', 'READING', 'EVENT');

-- CreateEnum
CREATE TYPE "BadgeRarity" AS ENUM ('COMMON', 'RARE', 'EPIC', 'LEGENDARY');

-- CreateEnum
CREATE TYPE "BadgeStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "BadgeRuleType" AS ENUM ('TICKET_COUNT', 'CATEGORY_COUNT', 'UNIQUE_PLACE_COUNT', 'SERIES_COMPLETE');

-- CreateTable
CREATE TABLE "records" (
    "id" UUID NOT NULL,
    "record_id" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID,
    "explorer_id" UUID NOT NULL,
    "trip_task_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "place_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "summary" VARCHAR(2000),
    "completed_date" DATE NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_answers" (
    "id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "task_question_id" UUID NOT NULL,
    "question_snapshot" VARCHAR(500) NOT NULL,
    "question_type_snapshot" "TaskQuestionType" NOT NULL,
    "answer_text" VARCHAR(4000),
    "answer_json" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "record_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_notes" (
    "id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "content" VARCHAR(4000) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "record_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_media" (
    "id" UUID NOT NULL,
    "media_id" VARCHAR(32) NOT NULL,
    "record_id" UUID NOT NULL,
    "uploader_user_id" UUID NOT NULL,
    "media_type" "RecordMediaType" NOT NULL,
    "object_key" VARCHAR(1024) NOT NULL,
    "thumbnail_key" VARCHAR(1024),
    "width" INTEGER,
    "height" INTEGER,
    "size" INTEGER,
    "mime_type" VARCHAR(255),
    "sort" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "record_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_stubs" (
    "id" UUID NOT NULL,
    "ticket_id" VARCHAR(32) NOT NULL,
    "ticket_number" VARCHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID,
    "explorer_id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "trip_task_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "place_id" UUID NOT NULL,
    "series_id" UUID,
    "title" VARCHAR(160) NOT NULL,
    "subtitle" VARCHAR(200),
    "ticket_style" "TicketStyle" NOT NULL,
    "category" VARCHAR(64) NOT NULL,
    "completed_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "ticket_stubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_folders" (
    "id" UUID NOT NULL,
    "folder_id" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 1,
    "ticket_count" INTEGER NOT NULL DEFAULT 0,
    "unlocked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ticket_folders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "series_progress" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "explorer_id" UUID NOT NULL,
    "series_id" UUID NOT NULL,
    "completed_count" INTEGER NOT NULL DEFAULT 0,
    "target_count" INTEGER NOT NULL,
    "progress_percent" INTEGER NOT NULL DEFAULT 0,
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "series_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "badges" (
    "id" UUID NOT NULL,
    "badge_id" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500) NOT NULL,
    "icon" VARCHAR(2048) NOT NULL,
    "cover" VARCHAR(2048),
    "category" VARCHAR(64) NOT NULL,
    "rarity" "BadgeRarity" NOT NULL DEFAULT 'COMMON',
    "status" "BadgeStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "badges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "badge_rules" (
    "id" UUID NOT NULL,
    "badge_id" UUID NOT NULL,
    "rule_type" "BadgeRuleType" NOT NULL,
    "target_count" INTEGER,
    "category" VARCHAR(64),
    "series_id" UUID,
    "unique_place_only" BOOLEAN NOT NULL DEFAULT false,
    "annual_reset" BOOLEAN NOT NULL DEFAULT false,
    "rule_config" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "badge_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_badges" (
    "id" UUID NOT NULL,
    "user_badge_id" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "explorer_id" UUID NOT NULL,
    "badge_id" UUID NOT NULL,
    "unlocked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "progress_snapshot" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_badges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "records_record_id_key" ON "records"("record_id");

-- CreateIndex
CREATE UNIQUE INDEX "records_trip_task_id_key" ON "records"("trip_task_id");

-- CreateIndex
CREATE INDEX "records_user_id_deleted_at_idx" ON "records"("user_id", "deleted_at");

-- CreateIndex
CREATE INDEX "records_family_id_deleted_at_idx" ON "records"("family_id", "deleted_at");

-- CreateIndex
CREATE INDEX "records_explorer_id_completed_date_deleted_at_idx" ON "records"("explorer_id", "completed_date", "deleted_at");

-- CreateIndex
CREATE INDEX "records_task_id_completed_date_deleted_at_idx" ON "records"("task_id", "completed_date", "deleted_at");

-- CreateIndex
CREATE INDEX "records_place_id_completed_date_deleted_at_idx" ON "records"("place_id", "completed_date", "deleted_at");

-- CreateIndex
CREATE INDEX "record_answers_task_question_id_idx" ON "record_answers"("task_question_id");

-- CreateIndex
CREATE UNIQUE INDEX "record_answers_record_id_task_question_id_key" ON "record_answers"("record_id", "task_question_id");

-- CreateIndex
CREATE INDEX "record_notes_record_id_deleted_at_created_at_idx" ON "record_notes"("record_id", "deleted_at", "created_at");

-- CreateIndex
CREATE INDEX "record_notes_author_user_id_deleted_at_idx" ON "record_notes"("author_user_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "record_media_media_id_key" ON "record_media"("media_id");

-- CreateIndex
CREATE INDEX "record_media_record_id_sort_deleted_at_idx" ON "record_media"("record_id", "sort", "deleted_at");

-- CreateIndex
CREATE INDEX "record_media_uploader_user_id_deleted_at_idx" ON "record_media"("uploader_user_id", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_stubs_ticket_id_key" ON "ticket_stubs"("ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_stubs_ticket_number_key" ON "ticket_stubs"("ticket_number");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_stubs_record_id_key" ON "ticket_stubs"("record_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_stubs_trip_task_id_key" ON "ticket_stubs"("trip_task_id");

-- CreateIndex
CREATE INDEX "ticket_stubs_user_id_completed_at_deleted_at_idx" ON "ticket_stubs"("user_id", "completed_at", "deleted_at");

-- CreateIndex
CREATE INDEX "ticket_stubs_family_id_completed_at_deleted_at_idx" ON "ticket_stubs"("family_id", "completed_at", "deleted_at");

-- CreateIndex
CREATE INDEX "ticket_stubs_explorer_id_completed_at_deleted_at_idx" ON "ticket_stubs"("explorer_id", "completed_at", "deleted_at");

-- CreateIndex
CREATE INDEX "ticket_stubs_category_completed_at_deleted_at_idx" ON "ticket_stubs"("category", "completed_at", "deleted_at");

-- CreateIndex
CREATE INDEX "ticket_stubs_series_id_completed_at_deleted_at_idx" ON "ticket_stubs"("series_id", "completed_at", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_folders_folder_id_key" ON "ticket_folders"("folder_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_folders_user_id_key" ON "ticket_folders"("user_id");

-- CreateIndex
CREATE INDEX "series_progress_user_id_completed_at_idx" ON "series_progress"("user_id", "completed_at");

-- CreateIndex
CREATE INDEX "series_progress_series_id_completed_at_idx" ON "series_progress"("series_id", "completed_at");

-- CreateIndex
CREATE UNIQUE INDEX "series_progress_explorer_id_series_id_key" ON "series_progress"("explorer_id", "series_id");

-- CreateIndex
CREATE UNIQUE INDEX "badges_badge_id_key" ON "badges"("badge_id");

-- CreateIndex
CREATE INDEX "badges_status_deleted_at_idx" ON "badges"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "badge_rules_series_id_idx" ON "badge_rules"("series_id");

-- CreateIndex
CREATE UNIQUE INDEX "badge_rules_badge_id_rule_type_key" ON "badge_rules"("badge_id", "rule_type");

-- CreateIndex
CREATE UNIQUE INDEX "user_badges_user_badge_id_key" ON "user_badges"("user_badge_id");

-- CreateIndex
CREATE INDEX "user_badges_user_id_unlocked_at_idx" ON "user_badges"("user_id", "unlocked_at");

-- CreateIndex
CREATE INDEX "user_badges_badge_id_idx" ON "user_badges"("badge_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_badges_explorer_id_badge_id_key" ON "user_badges"("explorer_id", "badge_id");

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_explorer_id_fkey" FOREIGN KEY ("explorer_id") REFERENCES "explorer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_trip_task_id_fkey" FOREIGN KEY ("trip_task_id") REFERENCES "trip_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "records" ADD CONSTRAINT "records_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_answers" ADD CONSTRAINT "record_answers_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_answers" ADD CONSTRAINT "record_answers_task_question_id_fkey" FOREIGN KEY ("task_question_id") REFERENCES "task_questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_notes" ADD CONSTRAINT "record_notes_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_notes" ADD CONSTRAINT "record_notes_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_media" ADD CONSTRAINT "record_media_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_media" ADD CONSTRAINT "record_media_uploader_user_id_fkey" FOREIGN KEY ("uploader_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_explorer_id_fkey" FOREIGN KEY ("explorer_id") REFERENCES "explorer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_trip_task_id_fkey" FOREIGN KEY ("trip_task_id") REFERENCES "trip_tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_stubs" ADD CONSTRAINT "ticket_stubs_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "exploration_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_folders" ADD CONSTRAINT "ticket_folders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "series_progress" ADD CONSTRAINT "series_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "series_progress" ADD CONSTRAINT "series_progress_explorer_id_fkey" FOREIGN KEY ("explorer_id") REFERENCES "explorer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "series_progress" ADD CONSTRAINT "series_progress_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "exploration_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "badge_rules" ADD CONSTRAINT "badge_rules_badge_id_fkey" FOREIGN KEY ("badge_id") REFERENCES "badges"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "badge_rules" ADD CONSTRAINT "badge_rules_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "exploration_series"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_explorer_id_fkey" FOREIGN KEY ("explorer_id") REFERENCES "explorer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_badge_id_fkey" FOREIGN KEY ("badge_id") REFERENCES "badges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
