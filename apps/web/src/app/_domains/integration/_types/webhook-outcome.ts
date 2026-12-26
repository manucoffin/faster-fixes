/**
 * What a Tracker webhook orchestration service tells its route. A route may
 * echo a reason in its response, so a reason is never rephrased.
 */
export type TrackerWebhookOutcome =
  /** The delivery was processed: a write happened or a job was queued. */
  | { status: "accepted" }
  /**
   * Authentic but not for us: an event type or an action we do not handle, or
   * no Installation behind it. Deliberately not an error, so the Tracker does
   * not retry a delivery we will never want.
   */
  | { status: "ignored"; reason: string }
  /**
   * Already processed. The reason is echoed in the response body, in the
   * wording the Tracker already receives: `duplicate delivery` for GitHub,
   * `duplicate_delivery` for Linear.
   */
  | { status: "skipped"; reason: string };
