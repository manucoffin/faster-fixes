-- AlterTable
ALTER TABLE "feedback" ADD COLUMN     "audioMap" JSONB,
ADD COLUMN     "joinedAudioContentType" TEXT,
ADD COLUMN     "joinedAudioDurationMs" INTEGER,
ADD COLUMN     "joinedAudioId" TEXT;

-- CreateTable
CREATE TABLE "feedback_transcripts" (
    "feedbackId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'pending',
    "language" TEXT,
    "sentences" JSONB NOT NULL DEFAULT '[]',
    "firstSentence" TEXT NOT NULL DEFAULT '',
    "settledAt" TIMESTAMP(3),

    CONSTRAINT "feedback_transcripts_pkey" PRIMARY KEY ("feedbackId")
);

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_joinedAudioId_fkey" FOREIGN KEY ("joinedAudioId") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_transcripts" ADD CONSTRAINT "feedback_transcripts_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

