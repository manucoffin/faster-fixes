-- AlterTable
ALTER TABLE "reviewer" ADD COLUMN     "stoppedEmailFingerprints" TEXT[] DEFAULT ARRAY[]::TEXT[];
