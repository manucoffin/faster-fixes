-- One snapshot per Payload version of a Webhook event. The snapshot each
-- event stored so far was built for Payload version 1; one already deleted
-- leaves no row.

-- CreateTable
CREATE TABLE "webhook_event_snapshot" (
    "webhookEventId" TEXT NOT NULL,
    "payloadVersion" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "webhook_event_snapshot_pkey" PRIMARY KEY ("webhookEventId","payloadVersion")
);

-- AddForeignKey
ALTER TABLE "webhook_event_snapshot" ADD CONSTRAINT "webhook_event_snapshot_webhookEventId_fkey" FOREIGN KEY ("webhookEventId") REFERENCES "webhook_event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- MoveData
INSERT INTO "webhook_event_snapshot" ("webhookEventId", "payloadVersion", "payload")
SELECT "id", 1, "payload" FROM "webhook_event" WHERE "payload" IS NOT NULL AND "payload" <> 'null'::jsonb;

-- AlterTable
ALTER TABLE "webhook_event" DROP COLUMN "payload";
