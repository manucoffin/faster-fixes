-- AlterTable
ALTER TABLE "agent_token" ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "lastV1CallAt" TIMESTAMP(3);

-- AddForeignKey
ALTER TABLE "agent_token" ADD CONSTRAINT "agent_token_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;
