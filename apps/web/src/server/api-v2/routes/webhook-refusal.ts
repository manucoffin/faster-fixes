import { WebhooksCoverageRequiredError } from "@/app/_domains/webhooks";

import { ProblemError } from "../problem-error";

/**
 * The one place the refusals of the webhook services become a status and a
 * code (ADR-0012), shared by every Webhook endpoint operation. Anything else
 * is rethrown for the app's error handler.
 */
export function rethrowWebhookRefusal(error: unknown): never {
  if (error instanceof WebhooksCoverageRequiredError) {
    throw new ProblemError({
      status: 403,
      code: error.reason,
      detail:
        "A Webhook endpoint receives Feedback of every Project it covers, so reaching endpoints requires an API token that covers every Project. This token is restricted to a chosen list.",
    });
  }
  throw error;
}
