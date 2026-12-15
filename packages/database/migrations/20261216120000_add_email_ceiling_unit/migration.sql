-- CreateTable
CREATE TABLE "email_ceiling_unit" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "email_ceiling_unit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_ceiling_unit_organizationId_createdAt_idx" ON "email_ceiling_unit"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "email_ceiling_unit_createdAt_idx" ON "email_ceiling_unit"("createdAt");

-- AddForeignKey
ALTER TABLE "email_ceiling_unit" ADD CONSTRAINT "email_ceiling_unit_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

