-- Reviewers of a Video may now hold an address they set themselves, and may
-- share one. The address stays unique among the Widget Reviewers of a Project
-- only. Prisma cannot describe a partial index, so the schema keeps the plain
-- @@unique; Prisma compares the indexed columns and not the predicate, so
-- this causes no drift.

-- DropIndex
DROP INDEX "reviewer_projectId_email_key";

-- CreateIndex
CREATE UNIQUE INDEX "reviewer_projectId_email_key" ON "reviewer"("projectId", "email") WHERE "videoId" IS NULL;
