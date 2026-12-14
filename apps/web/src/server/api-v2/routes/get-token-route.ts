import { z } from "@hono/zod-openapi";

import { createApiV2Route } from "../create-api-v2-route";

import type { AuthenticatedApiToken } from "../find-api-token";
import { ProblemSchema } from "../problem";

export const TokenSchema = z
  .object({
    id: z.string().openapi({ example: "5b0e7f9e-3c1a-4d6b-9f7e-2a8c1d4e6f00" }),
    name: z.string().openapi({ example: "Release bot" }),
    scopes: z.array(z.string()).openapi({
      description: "What the token may do.",
      example: ["feedbacks:read", "feedbacks:write"],
    }),
    created_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-12-01T09:30:00.000Z",
    }),
  })
  .openapi("Token");

export const getTokenRoute = createApiV2Route({
  method: "get",
  path: "/token",
  operationId: "getToken",
  tags: ["Token"],
  summary: "Read the calling token.",
  description:
    "Returns the API token the request authenticates with: its name and scopes. Any token may call it. The secret is never returned.",
  scopes: [],
  responses: {
    200: {
      description: "The calling token.",
      content: {
        "application/json": {
          schema: TokenSchema,
          example: {
            id: "5b0e7f9e-3c1a-4d6b-9f7e-2a8c1d4e6f00",
            name: "Release bot",
            scopes: ["feedbacks:read", "feedbacks:write"],
            created_at: "2026-12-01T09:30:00.000Z",
          },
        },
      },
    },
    401: {
      description: "The token is missing, unknown or revoked.",
      content: { "application/problem+json": { schema: ProblemSchema } },
    },
  },
});

/** The calling token in the `Token` shape: never the secret or its last four. */
export function serializeToken(
  apiToken: AuthenticatedApiToken,
): z.infer<typeof TokenSchema> {
  return {
    id: apiToken.id,
    name: apiToken.name,
    scopes: apiToken.scopes,
    created_at: apiToken.createdAt.toISOString(),
  };
}
