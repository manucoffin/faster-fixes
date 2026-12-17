-- The MCP client a Member acted through, copied on the Activity entry and on
-- the Comment. Existing rows were written in the dashboard: null, no backfill.

-- AlterTable
ALTER TABLE "activity_entry" ADD COLUMN     "actorClientName" TEXT;

-- AlterTable
ALTER TABLE "comment" ADD COLUMN     "authorClientName" TEXT;
