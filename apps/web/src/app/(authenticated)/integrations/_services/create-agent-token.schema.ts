import { z } from "zod";

/**
 * The scopes offered when creating an API token: one `read` / `write` pair per
 * resource, where `write` does not imply `read`, plus `comments:reply`. The
 * legacy `feedbacks:update_status` and `feedbacks:create` are no longer offered
 * and stay stored on the tokens that hold them (ADR-0038).
 */
export const API_TOKEN_SCOPES = [
  "feedbacks:read",
  "feedbacks:write",
  "projects:read",
  "projects:write",
  "reviewers:read",
  "reviewers:write",
  "webhooks:read",
  "webhooks:write",
  "comments:read",
  "comments:write",
  "comments:reply",
] as const;

export const API_TOKEN_EXPIRIES = ["never", "30", "90", "365"] as const;

export const CreateAgentTokenSchema = z
  .object({
    organizationId: z.string(),
    name: z.string().trim().min(1, "Name is required.").max(100),
    scopes: z
      .array(z.enum(API_TOKEN_SCOPES))
      .min(1, "Select at least one permission."),
    // Days until the token expires, or `never`.
    expiry: z.enum(API_TOKEN_EXPIRIES),
  })
  .refine(
    ({ scopes }) =>
      !scopes.includes("comments:reply") || scopes.includes("comments:write"),
    {
      path: ["scopes"],
      message: "Replying to comments requires write access to comments.",
    },
  );

export type CreateAgentTokenInput = z.infer<typeof CreateAgentTokenSchema>;
