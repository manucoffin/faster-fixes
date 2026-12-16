import { z } from "@hono/zod-openapi";

import { WEBHOOK_ENDPOINT_EXAMPLE } from "./webhook-endpoint-schema";

export const WebhookSigningSecretSchema = z
  .object({
    signing_secret: z.string().openapi({
      description:
        "The current Signing secret, which signs every request to the endpoint. The previous one is never returned.",
      example: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
    }),
    previous_expires_at: z.string().nullable().openapi({
      description:
        "ISO 8601, UTC. While an overlap is open, when the previous Signing secret stops signing requests; `null` outside an overlap.",
      example: "2026-12-17T10:00:00.000Z",
    }),
  })
  .openapi("WebhookSigningSecret");

export type ApiV2WebhookSigningSecret = z.infer<
  typeof WebhookSigningSecretSchema
>;

export const WEBHOOK_SIGNING_SECRET_EXAMPLE: ApiV2WebhookSigningSecret = {
  signing_secret: "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw",
  previous_expires_at: "2026-12-17T10:00:00.000Z",
};

/** The `{id}` path parameter of the Signing secret operations. */
export const WebhookEndpointIdParamsSchema = z.object({
  id: z.string().openapi({
    param: { name: "id", in: "path" },
    description: "The id of the Webhook endpoint.",
    example: WEBHOOK_ENDPOINT_EXAMPLE.id,
  }),
});

/** The service's Signing secret read as the API returns it. */
export function serializeWebhookSigningSecret({
  signingSecret,
  previousExpiresAt,
}: {
  signingSecret: string;
  previousExpiresAt: Date | null;
}): ApiV2WebhookSigningSecret {
  return {
    signing_secret: signingSecret,
    previous_expires_at: previousExpiresAt?.toISOString() ?? null,
  };
}
