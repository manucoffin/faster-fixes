-- An MCP connection is one consent per Member, client and Organization, and
-- records when it was last used. Existing rows: never used through /api/mcp,
-- so null, no backfill.

-- AlterTable
ALTER TABLE "oauthConsent" ADD COLUMN     "lastUsedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "oauthConsent_userId_clientId_referenceId_key" ON "oauthConsent"("userId", "clientId", "referenceId");
