-- CreateTable
CREATE TABLE "activity_entry" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "feedbackId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "actorKind" TEXT NOT NULL,
    "actorUserId" TEXT,
    "actorReviewerId" TEXT,
    "actorTokenId" TEXT,
    "actorTracker" TEXT,
    "actorName" TEXT NOT NULL,

    CONSTRAINT "activity_entry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activity_entry_feedbackId_createdAt_idx" ON "activity_entry"("feedbackId", "createdAt");

-- CreateIndex
CREATE INDEX "activity_entry_actorUserId_idx" ON "activity_entry"("actorUserId");

-- CreateIndex
CREATE INDEX "activity_entry_actorReviewerId_idx" ON "activity_entry"("actorReviewerId");

-- CreateIndex
CREATE INDEX "activity_entry_actorTokenId_idx" ON "activity_entry"("actorTokenId");

-- AddForeignKey
ALTER TABLE "activity_entry" ADD CONSTRAINT "activity_entry_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_entry" ADD CONSTRAINT "activity_entry_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_entry" ADD CONSTRAINT "activity_entry_actorReviewerId_fkey" FOREIGN KEY ("actorReviewerId") REFERENCES "reviewer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_entry" ADD CONSTRAINT "activity_entry_actorTokenId_fkey" FOREIGN KEY ("actorTokenId") REFERENCES "agent_token"("id") ON DELETE SET NULL ON UPDATE CASCADE;
