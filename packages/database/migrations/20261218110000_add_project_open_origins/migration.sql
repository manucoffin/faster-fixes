-- A Project's Open origins: Allowed origins where anyone can give Feedback
-- without a Reviewer token. Existing Projects start with none, with no backfill.

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "openOrigins" TEXT[] DEFAULT ARRAY[]::TEXT[];
