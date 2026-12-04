import type { z } from "zod";
import type { WebhookDeliveryStatusEnum } from "../_helpers/webhook-delivery-status";

export type WebhookDeliveryStatus = z.infer<typeof WebhookDeliveryStatusEnum>;
