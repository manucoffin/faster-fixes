-- CreateTable
CREATE TABLE "api_idempotency_key" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "tokenId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "responseStatus" INTEGER,
    "responseHeaders" JSONB,
    "responseBody" TEXT,

    CONSTRAINT "api_idempotency_key_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "api_idempotency_key_expiresAt_idx" ON "api_idempotency_key"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "api_idempotency_key_tokenId_key_key" ON "api_idempotency_key"("tokenId", "key");

-- AddForeignKey
ALTER TABLE "api_idempotency_key" ADD CONSTRAINT "api_idempotency_key_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "agent_token"("id") ON DELETE CASCADE ON UPDATE CASCADE;
