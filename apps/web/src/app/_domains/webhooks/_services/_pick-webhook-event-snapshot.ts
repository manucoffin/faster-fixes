import type { WebhookEventSnapshot } from "./_webhook-event-store";

/**
 * The body a Delivery sends: the snapshot of its endpoint's Payload version,
 * null when it was removed or never built for that version.
 */
export function pickWebhookEventSnapshot(
  snapshots: WebhookEventSnapshot[],
  payloadVersion: number,
): unknown {
  return (
    snapshots.find((snapshot) => snapshot.payloadVersion === payloadVersion)
      ?.payload ?? null
  );
}
