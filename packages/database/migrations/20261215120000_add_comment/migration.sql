-- CreateTable
CREATE TABLE "comment" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "feedbackId" TEXT NOT NULL,
    "visibility" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "editedAt" TIMESTAMP(3),
    "authorKind" TEXT NOT NULL,
    "authorUserId" TEXT,
    "authorReviewerId" TEXT,
    "authorTokenId" TEXT,
    "authorName" TEXT NOT NULL,

    CONSTRAINT "comment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "comment_feedbackId_createdAt_idx" ON "comment"("feedbackId", "createdAt");

-- CreateIndex
CREATE INDEX "comment_authorUserId_idx" ON "comment"("authorUserId");

-- CreateIndex
CREATE INDEX "comment_authorReviewerId_idx" ON "comment"("authorReviewerId");

-- CreateIndex
CREATE INDEX "comment_authorTokenId_idx" ON "comment"("authorTokenId");

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_authorReviewerId_fkey" FOREIGN KEY ("authorReviewerId") REFERENCES "reviewer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment" ADD CONSTRAINT "comment_authorTokenId_fkey" FOREIGN KEY ("authorTokenId") REFERENCES "agent_token"("id") ON DELETE SET NULL ON UPDATE CASCADE;
