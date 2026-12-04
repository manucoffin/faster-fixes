import type { z } from "zod";
import type { WebhookEventTypeEnum } from "../_helpers/webhook-event-type";

export type WebhookEventType = z.infer<typeof WebhookEventTypeEnum>;
