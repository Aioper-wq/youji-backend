-- DropIndex
DROP INDEX "family_members_user_id_status_idx";

-- DropIndex
DROP INDEX "explorer_profiles_user_id_status_idx";

-- DropIndex
DROP INDEX "explorer_profiles_family_id_status_idx";

-- AlterTable
ALTER TABLE "users" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "families" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "family_members" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "explorer_profiles" ADD COLUMN "deleted_at" TIMESTAMPTZ(6);

-- CreateIndex
CREATE INDEX "users_status_deleted_at_idx" ON "users"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "families_status_deleted_at_idx" ON "families"("status", "deleted_at");

-- CreateIndex
CREATE INDEX "family_members_user_id_status_deleted_at_idx" ON "family_members"("user_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "family_members_family_id_status_deleted_at_idx" ON "family_members"("family_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "explorer_profiles_user_id_status_deleted_at_idx" ON "explorer_profiles"("user_id", "status", "deleted_at");

-- CreateIndex
CREATE INDEX "explorer_profiles_family_id_status_deleted_at_idx" ON "explorer_profiles"("family_id", "status", "deleted_at");
