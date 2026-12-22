import { z } from "@hono/zod-openapi";

import { deleteWebhookEndpoint } from "@/app/_domains/webhooks/_services/delete-webhook-endpoint";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import {
  WEBHOOK_ENDPOINT_EXAMPLE,
  toWebhookManager,
} from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const deleteWebhookEndpointRoute = createApiV2Route({
  method: "delete",
  path: "/webhook_endpoints/{id}",
  operationId: "deleteWebhookEndpoint",
  tags: ["Webhook endpoints"],
  summary: "Delete a Webhook endpoint",
  description:
    "Deletes a Webhook endpoint for good, with its Signing secrets, Deliveries and Attempts. No confirmation is asked, and an Attempt under way is not sent. Allowed on every Plan and while webhooks are not configured, so an Organization can always clean up. The token must cover every Project of the Organization. A second call answers `404`.",
  scopes: ["webhooks:write"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Webhook endpoint.",
        example: WEBHOOK_ENDPOINT_EXAMPLE.id,
      }),
    }),
  },
  responses: {
    204: { description: "The Webhook endpoint is deleted." },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `webhooks:write` (`insufficient_scope`), or is restricted to some Projects (`full_project_coverage_required`).",
      content: problemContent,
    },
    404: {
      description: "No Webhook endpoint of the Organization has this id.",
      content: problemContent,
    },
  },
});

/** Deletes a Webhook endpoint of the token's Organization. */
export async function removeWebhookEndpoint(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  await deleteWebhookEndpoint({
    endpointId: id,
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);
}
