-- AlterTable
ALTER TABLE "comment" ADD COLUMN     "notificationPending" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "notifiedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "comment_feedbackId_notificationPending_idx" ON "comment"("feedbackId", "notificationPending");
