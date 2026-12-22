import { z } from "@hono/zod-openapi";

import {
  WEBHOOK_ENDPOINT_CEILING,
  WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH,
  WebhookEventTypeEnum,
} from "@/app/_domains/webhooks";
import { createWebhookEndpoint } from "@/app/_domains/webhooks/_services/create-webhook-endpoint";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { LimitProblemSchema, ProblemSchema } from "../problem";
import {
  WEBHOOK_ENDPOINT_EXAMPLE,
  WebhookEndpointSchema,
  toWebhookManager,
} from "./webhook-endpoint-schema";
import { rethrowWebhookRefusal } from "./webhook-refusal";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

const WebhookEndpointCreateSchema = z
  .object({
    url: z.string().openapi({
      description:
        "Where each Webhook event is sent, by `POST`. On the cloud it must be `https`, carry no username or password, and reach a public address; a refused URL is pointed at on `#/url` with `invalid_url`, `https_required`, `url_credentials_refused` or `private_address`.",
      example: "https://hooks.example.com/faster-fixes",
    }),
    description: z
      .string()
      .trim()
      .max(WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional()
      .openapi({
        description: `A note for the team, ${WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH} characters at most. Left out, \`null\` or blank, the endpoint has none.`,
        example: "Mirrors Feedback into the release tracker.",
      }),
    event_types: z
      .array(WebhookEventTypeEnum)
      .min(1)
      .refine((types) => new Set(types).size === types.length, {
        message: "Each Webhook event type appears once.",
        params: { code: "duplicate_value" },
      })
      .openapi({
        description:
          "The Webhook event types it receives, at least one, each once. A type added to the catalogue later never reaches it.",
        example: ["feedback.created", "comment.created"],
      }),
    projects: z.array(z.string()).min(1).nullable().openapi({
      description:
        "`null` for every Project of the Organization, future ones included, or the ids of the chosen Projects. Required, so that covering every Project is always written out. An empty list is refused; an id that is no Project of the Organization is pointed at on its item with `project_not_found`.",
      example: null,
    }),
  })
  .strict()
  .openapi("WebhookEndpointCreate");

type WebhookEndpointCreate = z.infer<typeof WebhookEndpointCreateSchema>;

const SIGNING_SECRET_EXAMPLE = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";

const CreatedWebhookEndpointSchema = WebhookEndpointSchema.extend({
  signing_secret: z.string().openapi({
    description:
      "The Signing secret that signs every request to the endpoint. Store it with the receiver; it can be read again with `getWebhookSigningSecret`.",
    example: SIGNING_SECRET_EXAMPLE,
  }),
}).openapi("CreatedWebhookEndpoint");

export const createWebhookEndpointRoute = createApiV2Route({
  method: "post",
  path: "/webhook_endpoints",
  operationId: "createWebhookEndpoint",
  tags: ["Webhook endpoints"],
  summary: "Create a Webhook endpoint",
  description: `Registers a Webhook endpoint in the token's Organization and returns it with its Signing secret, so a receiver is provisioned in one call. \`url\`, \`event_types\` and \`projects\` are required. Every new endpoint is sent Payload version 2; the body cannot choose another. The token must cover every Project of the Organization. The Plan must include webhooks, and on the cloud an Organization holds ${WEBHOOK_ENDPOINT_CEILING} endpoints at most, Disabled ones included; a self-hosted instance has no ceiling.`,
  scopes: ["webhooks:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: WebhookEndpointCreateSchema,
          example: {
            url: "https://hooks.example.com/faster-fixes",
            description: "Mirrors Feedback into the release tracker.",
            event_types: ["feedback.created", "comment.created"],
            projects: null,
          },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The Webhook endpoint is created. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`, and registers nothing.",
      headers: {
        Location: {
          description: "The URL of the created Webhook endpoint.",
          schema: {
            type: "string",
            example: `/api/v2/webhook_endpoints/${WEBHOOK_ENDPOINT_EXAMPLE.id}`,
          },
        },
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
      content: {
        "application/json": {
          schema: CreatedWebhookEndpointSchema,
          example: {
            ...WEBHOOK_ENDPOINT_EXAMPLE,
            signing_secret: SIGNING_SECRET_EXAMPLE,
          },
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown or read-only field, a missing `url`, `event_types` or `projects`, an unknown or repeated event type, an empty `projects`, a too long `description`, a refused URL on `#/url` (`invalid_url`, `https_required`, `url_credentials_refused`, `private_address`), or an item of `projects` that is no Project of the Organization (`project_not_found`). Each faulty field is pointed at in `errors`.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: `The token does not hold \`webhooks:write\` (\`insufficient_scope\`), is restricted to some Projects (\`full_project_coverage_required\`), the Plan does not include webhooks (\`plan_feature_unavailable\`), or the Organization holds ${WEBHOOK_ENDPOINT_CEILING} endpoints on the cloud (\`limit_reached\`, with \`resource: "webhook_endpoints"\`, \`limit\` and \`current\`).`,
      content: {
        "application/problem+json": { schema: LimitProblemSchema },
      },
    },
    409: {
      description:
        "A request with the same `Idempotency-Key` is still running (`idempotency_request_in_progress`).",
      content: problemContent,
    },
    422: {
      description:
        "The `Idempotency-Key` was used in the last 24 hours with another request (`idempotency_key_reused`).",
      content: problemContent,
    },
    503: {
      description:
        "Webhooks are not configured on this instance: the Signing secret encryption key is missing (`webhooks_not_configured`).",
      content: problemContent,
    },
  },
});

/** Registers the Webhook endpoint in the token's Organization. */
export function postWebhookEndpoint(
  body: WebhookEndpointCreate,
  apiToken: AuthenticatedApiToken,
) {
  return createWebhookEndpoint({
    organizationId: apiToken.organizationId,
    url: body.url,
    description: body.description ?? "",
    eventTypes: body.event_types,
    coversAllProjects: body.projects === null,
    projectIds: body.projects ?? [],
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);
}

/** Where the created Webhook endpoint is read, for the `Location` header. */
export function webhookEndpointLocation(endpointId: string) {
  return `/api/v2/webhook_endpoints/${endpointId}`;
}
