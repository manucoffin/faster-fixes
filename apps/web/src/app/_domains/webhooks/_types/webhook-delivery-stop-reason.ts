import type { z } from "zod";
import type { WebhookDeliveryStopReasonEnum } from "../_helpers/webhook-delivery-stop-reason";

export type WebhookDeliveryStopReason = z.infer<
  typeof WebhookDeliveryStopReasonEnum
>;
