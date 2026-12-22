-- The shape of the body an endpoint receives. Every existing endpoint
-- receives Payload version 1.
ALTER TABLE "webhook_endpoint" ADD COLUMN "payloadVersion" INTEGER NOT NULL DEFAULT 1;
