-- AlterTable
ALTER TABLE "reviewer" ADD COLUMN "email" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "reviewer_projectId_email_key" ON "reviewer"("projectId", "email");
