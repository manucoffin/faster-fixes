-- CreateTable
CREATE TABLE "narrated_recording_limit_notice" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "windowKey" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "narrated_recording_limit_notice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "narrated_recording_limit_notice_organizationId_windowKey_key" ON "narrated_recording_limit_notice"("organizationId", "windowKey");

-- AddForeignKey
ALTER TABLE "narrated_recording_limit_notice" ADD CONSTRAINT "narrated_recording_limit_notice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
