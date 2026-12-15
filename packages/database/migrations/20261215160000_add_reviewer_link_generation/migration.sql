-- AlterTable: every existing Reviewer receives its own random link generation
-- value; the column default is the client's, so the database keeps none.
ALTER TABLE "reviewer" ADD COLUMN "linkGeneration" TEXT NOT NULL DEFAULT gen_random_uuid()::text;
ALTER TABLE "reviewer" ALTER COLUMN "linkGeneration" DROP DEFAULT;
