-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "PlaceCategory" AS ENUM ('MUSEUM', 'SCIENCE_MUSEUM', 'CULTURAL_CENTER', 'LIBRARY', 'SCENIC_AREA', 'MOUNTAIN', 'NATURAL', 'HISTORICAL_CULTURAL', 'CITY', 'OTHER');

-- CreateEnum
CREATE TYPE "PlaceStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TaskType" AS ENUM ('OFFICIAL', 'SERIES', 'PLACE', 'NATURE', 'CULTURE', 'CITY', 'PARENT_CHILD', 'FREE');

-- CreateEnum
CREATE TYPE "TaskDifficulty" AS ENUM ('EASY', 'MODERATE', 'CHALLENGING');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TaskQuestionType" AS ENUM ('TEXT', 'CHOICE', 'PHOTO', 'CHECKIN');

-- CreateEnum
CREATE TYPE "ExplorationSeriesRuleType" AS ENUM ('COUNT', 'UNIQUE_PLACE_COUNT', 'DESIGNATED_PLACE_LIST', 'CATEGORY_COUNT', 'SEASONAL_COUNT', 'ANNUAL_COUNT', 'TIME_LIMIT');

-- CreateEnum
CREATE TYPE "ExplorationSeriesStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TripTaskStatus" AS ENUM ('PLANNING', 'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TripTaskEventType" AS ENUM ('CREATE', 'CHANGE_DATE', 'POSTPONE', 'CANCEL', 'START', 'COMPLETE');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'USER';

-- CreateTable
CREATE TABLE "places" (
    "id" UUID NOT NULL,
    "place_id" VARCHAR(32) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "subtitle" VARCHAR(200),
    "description" TEXT,
    "category" "PlaceCategory" NOT NULL,
    "country" VARCHAR(100) NOT NULL DEFAULT '中国',
    "province" VARCHAR(100),
    "city" VARCHAR(100),
    "district" VARCHAR(100),
    "address" VARCHAR(500),
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "cover" VARCHAR(2048),
    "opening_hours" VARCHAR(500),
    "reservation_required" BOOLEAN NOT NULL DEFAULT false,
    "official_url" VARCHAR(2048),
    "contact_phone" VARCHAR(64),
    "status" "PlaceStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "task_id" VARCHAR(32) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "subtitle" VARCHAR(200),
    "cover" VARCHAR(2048),
    "description" TEXT,
    "category" VARCHAR(64) NOT NULL,
    "task_type" "TaskType" NOT NULL,
    "difficulty" "TaskDifficulty" NOT NULL DEFAULT 'EASY',
    "age_min" INTEGER,
    "age_max" INTEGER,
    "estimated_duration" INTEGER,
    "place_id" UUID,
    "equipment_list" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reservation_info" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_questions" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "question" VARCHAR(500) NOT NULL,
    "description" VARCHAR(1000),
    "question_type" "TaskQuestionType" NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "required" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "task_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exploration_series" (
    "id" UUID NOT NULL,
    "series_id" VARCHAR(32) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "subtitle" VARCHAR(200),
    "cover" VARCHAR(2048),
    "description" TEXT,
    "category" VARCHAR(64),
    "rule_type" "ExplorationSeriesRuleType" NOT NULL,
    "target_count" INTEGER,
    "status" "ExplorationSeriesStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "exploration_series_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exploration_series_items" (
    "id" UUID NOT NULL,
    "series_id" UUID NOT NULL,
    "place_id" UUID,
    "task_id" UUID,
    "sort" INTEGER NOT NULL DEFAULT 0,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exploration_series_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_tasks" (
    "id" UUID NOT NULL,
    "trip_task_id" VARCHAR(32) NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID,
    "explorer_id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "idempotency_key" VARCHAR(128),
    "status" "TripTaskStatus" NOT NULL DEFAULT 'PLANNING',
    "planned_date" DATE,
    "start_time" TIMESTAMPTZ(6),
    "end_time" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "cancelled_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "trip_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_task_events" (
    "id" UUID NOT NULL,
    "trip_task_id" UUID NOT NULL,
    "operator_user_id" UUID NOT NULL,
    "event_type" "TripTaskEventType" NOT NULL,
    "old_value" JSONB,
    "new_value" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_task_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "places_place_id_key" ON "places"("place_id");

-- CreateIndex
CREATE INDEX "places_city_category_status_deleted_at_idx" ON "places"("city", "category", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "places_category_status_deleted_at_idx" ON "places"("category", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "places_status_deleted_at_idx" ON "places"("status", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_task_id_key" ON "tasks"("task_id");

-- CreateIndex
CREATE INDEX "tasks_place_id_status_deleted_at_idx" ON "tasks"("place_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_category_task_type_status_deleted_at_idx" ON "tasks"("category", "task_type", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_status_deleted_at_idx" ON "tasks"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "task_questions_task_id_sort_idx" ON "task_questions"("task_id", "sort");

-- CreateIndex
CREATE UNIQUE INDEX "task_questions_task_id_sort_key" ON "task_questions"("task_id", "sort");

-- CreateIndex
CREATE UNIQUE INDEX "exploration_series_series_id_key" ON "exploration_series"("series_id");

-- CreateIndex
CREATE INDEX "exploration_series_category_status_deleted_at_idx" ON "exploration_series"("category", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "exploration_series_status_deleted_at_idx" ON "exploration_series"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "exploration_series_items_series_id_sort_idx" ON "exploration_series_items"("series_id", "sort");

-- CreateIndex
CREATE UNIQUE INDEX "exploration_series_items_series_id_place_id_key" ON "exploration_series_items"("series_id", "place_id");

-- CreateIndex
CREATE UNIQUE INDEX "exploration_series_items_series_id_task_id_key" ON "exploration_series_items"("series_id", "task_id");

-- CreateIndex
CREATE UNIQUE INDEX "trip_tasks_trip_task_id_key" ON "trip_tasks"("trip_task_id");

-- CreateIndex
CREATE INDEX "trip_tasks_user_id_status_deleted_at_idx" ON "trip_tasks"("user_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "trip_tasks_family_id_status_deleted_at_idx" ON "trip_tasks"("family_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "trip_tasks_explorer_id_status_deleted_at_idx" ON "trip_tasks"("explorer_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "trip_tasks_task_id_status_deleted_at_idx" ON "trip_tasks"("task_id", "status", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "trip_tasks_user_id_idempotency_key_key" ON "trip_tasks"("user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "trip_task_events_trip_task_id_created_at_idx" ON "trip_task_events"("trip_task_id", "created_at");

-- CreateIndex
CREATE INDEX "trip_task_events_operator_user_id_created_at_idx" ON "trip_task_events"("operator_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_questions" ADD CONSTRAINT "task_questions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exploration_series_items" ADD CONSTRAINT "exploration_series_items_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "exploration_series"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exploration_series_items" ADD CONSTRAINT "exploration_series_items_place_id_fkey" FOREIGN KEY ("place_id") REFERENCES "places"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exploration_series_items" ADD CONSTRAINT "exploration_series_items_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_tasks" ADD CONSTRAINT "trip_tasks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_tasks" ADD CONSTRAINT "trip_tasks_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_tasks" ADD CONSTRAINT "trip_tasks_explorer_id_fkey" FOREIGN KEY ("explorer_id") REFERENCES "explorer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_tasks" ADD CONSTRAINT "trip_tasks_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_tasks" ADD CONSTRAINT "trip_tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_task_events" ADD CONSTRAINT "trip_task_events_trip_task_id_fkey" FOREIGN KEY ("trip_task_id") REFERENCES "trip_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_task_events" ADD CONSTRAINT "trip_task_events_operator_user_id_fkey" FOREIGN KEY ("operator_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
