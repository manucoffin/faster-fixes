-- AlterTable: no Feedback is Awaiting reply before the release.
ALTER TABLE "feedback" ADD COLUMN     "awaitingReplySince" TIMESTAMP(3),
ADD COLUMN     "replyAnsweredAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "feedback_projectId_awaitingReplySince_idx" ON "feedback"("projectId", "awaitingReplySince");
