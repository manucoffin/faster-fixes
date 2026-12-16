-- An endpoint disabled through API v2 records the token that did it, with a
-- copy of its name so the page stays readable once the token is deleted.

-- AlterTable
ALTER TABLE "webhook_endpoint" ADD COLUMN     "disabledByTokenId" TEXT,
ADD COLUMN     "disabledByTokenName" TEXT;

-- CreateIndex
CREATE INDEX "webhook_endpoint_disabledByTokenId_idx" ON "webhook_endpoint"("disabledByTokenId");

-- AddForeignKey
ALTER TABLE "webhook_endpoint" ADD CONSTRAINT "webhook_endpoint_disabledByTokenId_fkey" FOREIGN KEY ("disabledByTokenId") REFERENCES "agent_token"("id") ON DELETE SET NULL ON UPDATE CASCADE;
