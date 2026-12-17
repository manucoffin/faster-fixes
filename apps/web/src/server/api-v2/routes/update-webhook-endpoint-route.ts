import { z } from "@hono/zod-openapi";

import {
  WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH,
  WebhookEventTypeEnum,
} from "@/app/_domains/webhooks";
import { updateWebhookEndpoint } from "@/app/_domains/webhooks/_services/update-webhook-endpoint";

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

// `url` and `event_types` cannot be cleared, so `null` is refused on each.
// Read-only fields are refused like any unknown field.
const WebhookEndpointUpdateSchema = z
  .object({
    url: z.string().optional().openapi({
      description:
        "Where each Webhook event is sent, by `POST`. A changed URL is checked as at creation and a refusal is pointed at on `#/url` with `invalid_url`, `https_required`, `url_credentials_refused` or `private_address`; the URL it already has is not checked again.",
      example: "https://hooks.example.com/faster-fixes",
    }),
    description: z
      .string()
      .trim()
      .max(WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional()
      .openapi({
        description: `A note for the team, ${WEBHOOK_ENDPOINT_DESCRIPTION_MAX_LENGTH} characters at most. \`null\` or blank clears it.`,
        example: "Mirrors Feedback into the release tracker.",
      }),
    event_types: z
      .array(WebhookEventTypeEnum)
      .min(1)
      .refine((types) => new Set(types).size === types.length, {
        message: "Each Webhook event type appears once.",
        params: { code: "duplicate_value" },
      })
      .optional()
      .openapi({
        description:
          "Replaces the Webhook event types it receives, at least one, each once, among those of its Payload version: a version 1 endpoint receives `feedback.created` and `feedback.status_changed` only.",
        example: ["feedback.created", "feedback.updated"],
      }),
    projects: z.array(z.string()).min(1).nullable().optional().openapi({
      description:
        "`null` covers every Project of the Organization, future ones included; a list replaces the chosen Projects. An empty list is refused; an id that is no Project of the Organization is pointed at on its item with `project_not_found`.",
      example: null,
    }),
    disabled: z.boolean().optional().openapi({
      description:
        '`true` disables it: it receives no Webhook event, none is sent later, and it reads `disabled_reason: "manual"`. `false` enables it, whoever disabled it, and restarts its health: its next failure starts a new streak. The value it already has changes nothing and succeeds. A version 1 endpoint cannot be enabled once API v1 is off (`409` `payload_version_ended`).',
      example: true,
    }),
  })
  .strict()
  .openapi("WebhookEndpointUpdate");

type WebhookEndpointUpdate = z.infer<typeof WebhookEndpointUpdateSchema>;

export const updateWebhookEndpointRoute = createApiV2Route({
  method: "patch",
  path: "/webhook_endpoints/{id}",
  operationId: "updateWebhookEndpoint",
  tags: ["Webhook endpoints"],
  summary: "Update a Webhook endpoint",
  description:
    "Changes a Webhook endpoint's URL, description, event types, Project coverage or Disabled state with a JSON Merge Patch and returns it whole: a field absent from the body is left unchanged. The whole body is checked before anything is written. Disabling records the token, which the dashboard shows. The Signing secret and the Payload version are left as they are; a version 1 endpoint can be edited within its own catalogue. The token must cover every Project of the Organization, and the Plan must include webhooks. `application/json` is accepted as well.",
  scopes: ["webhooks:write"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Webhook endpoint.",
        example: WEBHOOK_ENDPOINT_EXAMPLE.id,
      }),
    }),
    body: {
      required: true,
      content: {
        "application/merge-patch+json": {
          schema: WebhookEndpointUpdateSchema,
          example: { event_types: ["feedback.created", "feedback.updated"] },
        },
      },
    },
  },
  responses: {
    200: {
      description: "The Webhook endpoint, after the change.",
      content: {
        "application/json": {
          schema: WebhookEndpointSchema,
          example: {
            ...WEBHOOK_ENDPOINT_EXAMPLE,
            event_types: ["feedback.created", "feedback.updated"],
            updated_at: "2026-12-16T14:30:00.000Z",
          },
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown or read-only field, `null` on `url` or `event_types`, an unknown or repeated event type, a type outside the endpoint's Payload version, an empty `projects`, a too long `description`, a refused URL on `#/url` (`invalid_url`, `https_required`, `url_credentials_refused`, `private_address`), or an item of `projects` that is no Project of the Organization (`project_not_found`). Each faulty field is pointed at in `errors`, and nothing is written.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `webhooks:write` (`insufficient_scope`), is restricted to some Projects (`full_project_coverage_required`), or the Plan does not include webhooks (`plan_feature_unavailable`).",
      content: problemContent,
    },
    404: {
      description: "No Webhook endpoint of the Organization has this id.",
      content: problemContent,
    },
    409: {
      description:
        "`disabled: false` on a version 1 endpoint once API v1 is off (`payload_version_ended`): Payload version 1 has ended, so create a version 2 endpoint instead. Nothing is written.",
      content: problemContent,
    },
  },
});

/** Applies the patch to a Webhook endpoint of the token's Organization. */
export function patchWebhookEndpoint(
  id: string,
  body: WebhookEndpointUpdate,
  apiToken: AuthenticatedApiToken,
) {
  return updateWebhookEndpoint({
    endpointId: id,
    url: body.url,
    description: body.description,
    eventTypes: body.event_types,
    ...(body.projects !== undefined && {
      coversAllProjects: body.projects === null,
      projectIds: body.projects ?? [],
    }),
    disabled: body.disabled,
    ...toWebhookManager(apiToken),
  }).catch(rethrowWebhookRefusal);
}
