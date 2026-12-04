import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";
import { prismaWebhookSnapshotStore } from "./_prisma-webhook-snapshot-store";
import type {
  WebhookEventsAbout,
  WebhookSnapshotStore,
} from "./_webhook-snapshot-store";

/**
 * Removes what the Webhook events about deleted Feedback, or a deleted
 * Project, say: their snapshots are cleared and their Deliveries under way
 * fail with the "payload deleted" stop reason, so they are never sent. The
 * Webhook event, Delivery and Attempt rows stay until their 30 days are over.
 * Not an Attempt: no health field changes and no email is requested.
 *
 * Called before the deletion, with its transaction client as `db`: once the
 * Feedback is gone, its Webhook events no longer point to it.
 */
export async function deleteWebhookEventSnapshots(
  about: WebhookEventsAbout,
  {
    db = prisma,
    store = prismaWebhookSnapshotStore(db),
    now = () => new Date(),
  }: Partial<{
    db: Prisma.TransactionClient;
    store: WebhookSnapshotStore;
    now: () => Date;
  }> = {},
): Promise<void> {
  if ("feedbackIds" in about && about.feedbackIds.length === 0) return;

  await store.failDeliveriesUnderWay({
    about,
    stopReason: "payload_deleted",
    completedAt: now(),
  });
  await store.clearWebhookEventPayloads(about);
}
