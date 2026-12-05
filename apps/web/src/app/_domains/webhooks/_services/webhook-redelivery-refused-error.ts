import { ConflictError } from "@/server/errors/domain-errors";
import type { WebhookRedeliveryRefusal } from "../_types/webhook-redelivery-refusal";
import { getWebhookRedeliveryRefusalMessage } from "../_helpers/get-webhook-redelivery-refusal-message";

/**
 * A redelivery the Attempt service refused: the Delivery or its endpoint is
 * not, or no longer, in a state that allows one. The message is the sentence
 * for the screen; `reason` is the typed cause.
 */
export class WebhookRedeliveryRefusedError extends ConflictError {
  constructor(readonly reason: WebhookRedeliveryRefusal) {
    super(getWebhookRedeliveryRefusalMessage(reason));
  }
}
