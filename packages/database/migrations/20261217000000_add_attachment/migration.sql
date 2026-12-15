-- CreateTable
CREATE TABLE "attachment" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "organizationId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'uploading',
    "assetId" TEXT,
    "feedbackId" TEXT,
    "commentId" TEXT,
    "uploaderKind" TEXT NOT NULL,
    "uploaderUserId" TEXT,
    "uploaderReviewerId" TEXT,
    "uploaderTokenId" TEXT,

    CONSTRAINT "attachment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attachment_assetId_key" ON "attachment"("assetId");

-- CreateIndex
CREATE INDEX "attachment_organizationId_state_idx" ON "attachment"("organizationId", "state");

-- CreateIndex
CREATE INDEX "attachment_feedbackId_idx" ON "attachment"("feedbackId");

-- CreateIndex
CREATE INDEX "attachment_commentId_idx" ON "attachment"("commentId");

-- CreateIndex
CREATE INDEX "attachment_createdAt_idx" ON "attachment"("createdAt");

-- CreateIndex
CREATE INDEX "attachment_uploaderUserId_idx" ON "attachment"("uploaderUserId");

-- CreateIndex
CREATE INDEX "attachment_uploaderReviewerId_idx" ON "attachment"("uploaderReviewerId");

-- CreateIndex
CREATE INDEX "attachment_uploaderTokenId_idx" ON "attachment"("uploaderTokenId");

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_uploaderUserId_fkey" FOREIGN KEY ("uploaderUserId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_uploaderReviewerId_fkey" FOREIGN KEY ("uploaderReviewerId") REFERENCES "reviewer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_uploaderTokenId_fkey" FOREIGN KEY ("uploaderTokenId") REFERENCES "agent_token"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- An Attachment hangs under a Feedback or a Comment, never both.
ALTER TABLE "attachment" ADD CONSTRAINT "attachment_one_parent_check" CHECK ("feedbackId" IS NULL OR "commentId" IS NULL);
