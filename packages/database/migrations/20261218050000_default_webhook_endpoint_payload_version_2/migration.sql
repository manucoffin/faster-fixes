-- New Webhook endpoints are sent Payload version 2. Existing rows keep the
-- version they were created with.

-- AlterTable
ALTER TABLE "webhook_endpoint" ALTER COLUMN "payloadVersion" SET DEFAULT 2;
