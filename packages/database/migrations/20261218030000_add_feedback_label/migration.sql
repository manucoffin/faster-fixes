-- The Labels put on a Feedback. A row goes with either side, so deleting a
-- Label takes it off every Feedback without updating them.

-- CreateTable
CREATE TABLE "feedback_label" (
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "feedbackId" TEXT NOT NULL,
    "labelId" TEXT NOT NULL,

    CONSTRAINT "feedback_label_pkey" PRIMARY KEY ("feedbackId","labelId")
);

-- CreateIndex
CREATE INDEX "feedback_label_labelId_idx" ON "feedback_label"("labelId");

-- AddForeignKey
ALTER TABLE "feedback_label" ADD CONSTRAINT "feedback_label_feedbackId_fkey" FOREIGN KEY ("feedbackId") REFERENCES "feedback"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_label" ADD CONSTRAINT "feedback_label_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "label"("id") ON DELETE CASCADE ON UPDATE CASCADE;
