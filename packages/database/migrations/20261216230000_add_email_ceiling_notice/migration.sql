-- CreateTable
CREATE TABLE "email_ceiling_notice" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "periodKey" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "email_ceiling_notice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_ceiling_notice_organizationId_periodKey_key" ON "email_ceiling_notice"("organizationId", "periodKey");

-- AddForeignKey
ALTER TABLE "email_ceiling_notice" ADD CONSTRAINT "email_ceiling_notice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
