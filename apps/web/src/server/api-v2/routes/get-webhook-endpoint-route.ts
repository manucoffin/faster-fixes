import { z } from "@hono/zod-openapi";

import { getWebhookEndpoint } from "@/app/_domains/webhooks/_services/get-webhook-endpoint";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import {
  WEBHOOK_ENDPOINT_EXAMPLE,
  WebhookEndpointSchema,
  toWebhookManager,
} from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getWebhookEndpointRoute = createApiV2Route({
  method: "get",
  path: "/webhook_endpoints/{id}",
  operationId: "getWebhookEndpoint",
  tags: ["Webhook endpoints"],
  summary: "Read a Webhook endpoint",
  description:
    "Returns one Webhook endpoint of the Organization, on every Plan. No Signing secret is ever returned. An endpoint of another Organization answers `404`.",
  scopes: ["webhooks:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Webhook endpoint.",
        example: WEBHOOK_ENDPOINT_EXAMPLE.id,
      }),
    }),
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Webhook endpoint.",
      content: {
        "application/json": {
          schema: WebhookEndpointSchema,
          example: WEBHOOK_ENDPOINT_EXAMPLE,
        },
      },
    },
    400: {
      description: "A query parameter is unknown.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `webhooks:read` (`insufficient_scope`), or is restricted to some Projects (`full_project_coverage_required`).",
      content: problemContent,
    },
    404: {
      description: "No Webhook endpoint of the Organization has this id.",
      content: problemContent,
    },
  },
});

/** The Webhook endpoint `id`, among the Organization's own. */
export function readWebhookEndpoint(
  id: string,
  apiToken: AuthenticatedApiToken,
) {
  return getWebhookEndpoint({
    endpointId: id,
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);
}
