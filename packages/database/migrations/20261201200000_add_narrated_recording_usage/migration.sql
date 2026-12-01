-- CreateTable
CREATE TABLE "narrated_recording_usage" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "narrated_recording_usage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "narrated_recording_usage_organizationId_createdAt_idx" ON "narrated_recording_usage"("organizationId", "createdAt");

-- AddForeignKey
ALTER TABLE "narrated_recording_usage" ADD CONSTRAINT "narrated_recording_usage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
