-- AlterTable
ALTER TABLE "feedback" ADD COLUMN     "languageHint" JSONB,
ADD COLUMN     "recordingClientId" TEXT,
ADD COLUMN     "recordingForm" TEXT;

-- Every Recording stored until now was taken before a Selection.
UPDATE "feedback" SET "recordingForm" = 'automatic' WHERE "recordingId" IS NOT NULL;

-- CreateTable
CREATE TABLE "feedback_audio_segments" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "feedbackId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "contentType" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "durationMs" INTEGER NOT NULL,

    CONSTRAINT "feedback_audio_segments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "feedback_audio_segments_assetId_idx" ON "feedback_audio_segments"("assetId");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_audio_segments_feedbackId_position_key" ON "feedback_audio_segments"("feedbackId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_projectId_recordingClientId_key" ON "feedback"("projectId", "recordingClientId");

-- AddForeignKey
ALTER TABLE "feedback_audio_segments" ADD CONSTRAINT "feedback_audio_segments_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_audio_segments" ADD CONSTRAINT "feedback_audio_segments_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
