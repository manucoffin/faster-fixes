import { z } from "@hono/zod-openapi";

import {
  WebhookEventTypeEnum,
  type WebhookManager,
} from "@/app/_domains/webhooks";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";

const DISABLED_REASONS = [
  "manual",
  "failing",
  "payload_version_ended",
] as const;

export const WebhookEndpointSchema = z
  .object({
    id: z.string().openapi({
      description: "The `{id}` of the Webhook endpoint operations.",
      example: "8c1e4a2b-6d3f-4b5a-9e7c-1f2a3b4c5d6e",
    }),
    url: z.string().openapi({
      description: "Where each Webhook event is sent, by `POST`.",
      example: "https://hooks.example.com/faster-fixes",
    }),
    description: z.string().nullable().openapi({
      description: "A note for the team, `null` without one.",
      example: "Mirrors Feedback into the release tracker.",
    }),
    event_types: z.array(WebhookEventTypeEnum).openapi({
      description:
        "The Webhook event types it receives, chosen explicitly: a type added to the catalogue later never reaches it.",
      example: ["feedback.created", "comment.created"],
    }),
    projects: z.array(z.string()).nullable().openapi({
      description:
        "`null` for every Project of the Organization, future ones included, or the ids of the chosen Projects. A list whose Projects were all deleted reads `[]`: the endpoint receives nothing and never falls back to every Project.",
      example: null,
    }),
    payload_version: z.number().int().openapi({
      description:
        "The shape of the body it receives, fixed for the endpoint's life. Every new endpoint is version 2; version 1 marks one created earlier and ends with API v1.",
      example: 2,
    }),
    disabled: z.boolean().openapi({
      description:
        "Whether it is Disabled: it receives no Webhook event until enabled.",
      example: false,
    }),
    disabled_reason: z.enum(DISABLED_REASONS).nullable().openapi({
      description:
        "Why it is Disabled, `null` when enabled: `manual` when disabled on purpose, `failing` when its Deliveries kept failing, `payload_version_ended` for a version 1 endpoint once API v1 is off.",
      example: null,
    }),
    disabled_at: z.string().nullable().openapi({
      description: "ISO 8601, UTC. `null` when enabled.",
      example: null,
    }),
    failing_since: z.string().nullable().openapi({
      description:
        "ISO 8601, UTC. The start of its current streak of failed Deliveries, `null` while the last one succeeded.",
      example: null,
    }),
    created_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-12-02T10:15:00.000Z",
    }),
    updated_at: z.string().openapi({
      description:
        "ISO 8601, UTC. Moves on any change to the endpoint, its health included.",
      example: "2026-12-02T10:15:00.000Z",
    }),
  })
  .openapi("WebhookEndpoint");

type ApiV2WebhookEndpoint = z.infer<typeof WebhookEndpointSchema>;

/** The endpoint the reference shows, in a read and in a list. */
export const WEBHOOK_ENDPOINT_EXAMPLE: ApiV2WebhookEndpoint = {
  id: "8c1e4a2b-6d3f-4b5a-9e7c-1f2a3b4c5d6e",
  url: "https://hooks.example.com/faster-fixes",
  description: "Mirrors Feedback into the release tracker.",
  event_types: ["feedback.created", "comment.created"],
  projects: null,
  payload_version: 2,
  disabled: false,
  disabled_reason: null,
  disabled_at: null,
  failing_since: null,
  created_at: "2026-12-02T10:15:00.000Z",
  updated_at: "2026-12-02T10:15:00.000Z",
};

type WebhookEndpointRead = {
  id: string;
  url: string;
  description: string | null;
  eventTypes: ApiV2WebhookEndpoint["event_types"];
  coverage:
    | { kind: "all" }
    | { kind: "none" }
    | { kind: "projects"; projects: { id: string }[] };
  payloadVersion: number;
  disabled: {
    at: Date;
    reason: "member" | "failures" | "payload_version_ended";
  } | null;
  failingSince: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

const DISABLED_REASON = {
  member: "manual",
  failures: "failing",
  payload_version_ended: "payload_version_ended",
} as const;

function serializeProjects(coverage: WebhookEndpointRead["coverage"]) {
  if (coverage.kind === "all") return null;
  if (coverage.kind === "none") return [];
  return coverage.projects.map((project) => project.id);
}

/** A Webhook endpoint in the v2 conventions. Never a secret. */
export function serializeWebhookEndpoint(
  endpoint: WebhookEndpointRead,
): ApiV2WebhookEndpoint {
  return {
    id: endpoint.id,
    url: endpoint.url,
    description: endpoint.description,
    event_types: endpoint.eventTypes,
    projects: serializeProjects(endpoint.coverage),
    payload_version: endpoint.payloadVersion,
    disabled: endpoint.disabled !== null,
    disabled_reason: endpoint.disabled
      ? DISABLED_REASON[endpoint.disabled.reason]
      : null,
    disabled_at: endpoint.disabled?.at.toISOString() ?? null,
    failing_since: endpoint.failingSince?.toISOString() ?? null,
    created_at: endpoint.createdAt.toISOString(),
    updated_at: endpoint.updatedAt.toISOString(),
  };
}

/**
 * The token as the webhook services judge it: its Organization, and whether
 * it covers every Project, which every Webhook endpoint operation requires.
 */
export function toWebhookManager(
  apiToken: AuthenticatedApiToken,
): WebhookManager {
  return {
    apiToken: {
      id: apiToken.id,
      name: apiToken.name,
      organizationId: apiToken.organizationId,
      coversEveryProject: apiToken.coveredProjectIds === null,
    },
  };
}
