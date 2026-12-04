import { z } from "zod";

// Where a Delivery stands, stored as text on the Delivery: `pending` until its
// first Attempt, `retrying` between failed Attempts, then `succeeded` or
// `failed` for good.
export const WebhookDeliveryStatusEnum = z.enum([
  "pending",
  "retrying",
  "succeeded",
  "failed",
]);
