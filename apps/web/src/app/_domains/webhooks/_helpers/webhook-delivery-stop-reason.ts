import { z } from "zod";

// Why a Delivery failed before its Attempts ran out, stored as text on the
// Delivery. Null on a Delivery whose eighth Attempt failed.
export const WebhookDeliveryStopReasonEnum = z.enum([
  "endpoint_disabled",
  "payload_deleted",
  "runner_gave_up",
]);
