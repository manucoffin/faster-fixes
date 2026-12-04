import type { z } from "zod";
import type { WebhookAttemptFailureReasonEnum } from "../_helpers/webhook-attempt-failure-reason";

export type WebhookAttemptFailureReason = z.infer<
  typeof WebhookAttemptFailureReasonEnum
>;
