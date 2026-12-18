-- AlterTable
ALTER TABLE "reviewer" ADD COLUMN "videoShareTokenHash" TEXT;

-- Existing Reviewers of a Video count as on their Video's current Share link.
UPDATE "reviewer" SET "videoShareTokenHash" = "video"."shareTokenHash"
FROM "video" WHERE "reviewer"."videoId" = "video"."id";
