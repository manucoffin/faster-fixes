import { BadRequestError } from "@/server/errors/domain-errors";
import type { WebhookEndpointUrlRefusal } from "../_types/webhook-endpoint-url-refusal";

/**
 * A Webhook endpoint URL refused by the registration check. The message is the
 * sentence for the URL field; `reason` is the typed cause. The create and edit
 * services throw no other `BAD_REQUEST` outside schema validation, so a form
 * places a `BAD_REQUEST` with no `zodError` under its URL field.
 */
export class WebhookEndpointUrlRefusedError extends BadRequestError {
  constructor(
    readonly reason: WebhookEndpointUrlRefusal,
    message: string,
  ) {
    super(message);
  }
}
