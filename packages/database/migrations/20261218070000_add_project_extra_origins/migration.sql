-- A Project's Extra origins: other hosts of the same website the Widget
-- answers on. Existing Projects start with none, with no backfill.

-- AlterTable
ALTER TABLE "project" ADD COLUMN     "extraOrigins" TEXT[] DEFAULT ARRAY[]::TEXT[];
