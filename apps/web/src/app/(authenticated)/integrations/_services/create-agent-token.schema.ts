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

/**
 * Scopes whose operations reach the whole Organization, so they need a token
 * covering every Project and cannot be selected once a list is chosen.
 */
export const FullCoverageScopeSchema = z.enum([
  "webhooks:read",
  "webhooks:write",
] satisfies (typeof API_TOKEN_SCOPES)[number][]);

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
    // Project coverage: every Project, future ones included, or the list.
    coversAllProjects: z.boolean(),
    projectIds: z.array(z.string()),
  })
  .refine(
    ({ scopes }) =>
      !scopes.includes("comments:reply") || scopes.includes("comments:write"),
    {
      path: ["scopes"],
      message: "Replying to comments requires write access to comments.",
    },
  )
  .refine(
    ({ coversAllProjects, projectIds }) =>
      coversAllProjects || projectIds.length > 0,
    { path: ["projectIds"], message: "Choose at least one project." },
  )
  .refine(
    ({ coversAllProjects, scopes }) =>
      coversAllProjects ||
      !scopes.some((scope) => FullCoverageScopeSchema.safeParse(scope).success),
    {
      path: ["scopes"],
      message: "Webhook access requires a token covering every project.",
    },
  );

export type CreateAgentTokenInput = z.infer<typeof CreateAgentTokenSchema>;
