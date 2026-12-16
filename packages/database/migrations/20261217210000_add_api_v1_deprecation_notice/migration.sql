-- CreateTable
CREATE TABLE "api_v1_deprecation_notice" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sunsetAt" TIMESTAMP(3) NOT NULL,
    "moment" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,

    CONSTRAINT "api_v1_deprecation_notice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "api_v1_deprecation_notice_organizationId_sunsetAt_moment_key" ON "api_v1_deprecation_notice"("organizationId", "sunsetAt", "moment");

-- AddForeignKey
ALTER TABLE "api_v1_deprecation_notice" ADD CONSTRAINT "api_v1_deprecation_notice_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
