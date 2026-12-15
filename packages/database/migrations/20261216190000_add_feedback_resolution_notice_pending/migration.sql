-- AlterTable
ALTER TABLE "feedback" ADD COLUMN     "resolutionNoticePending" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "feedback_reviewerId_resolutionNoticePending_idx" ON "feedback"("reviewerId", "resolutionNoticePending");
