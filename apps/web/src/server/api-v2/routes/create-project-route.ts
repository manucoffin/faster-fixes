import { z } from "@hono/zod-openapi";

import {
  FullProjectCoverageRequiredError,
  ProjectsCeilingReachedError,
} from "@/app/_domains/project";
import { createProject } from "@/app/_domains/project/_services/create-project";
import { DomainSchema } from "@/app/_domains/project/_services/domain.schema";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { PlanLimitProblemSchema, ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import { PROJECT_EXAMPLE, ProjectSchema } from "./project-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

/**
 * A domain as both transports take it: a URL or a hostname, normalised. Built
 * here so that the MCP tools reach the project domain through an exempt file.
 */
export const ProjectDomainInput = z.string().pipe(DomainSchema);

const ProjectCreateSchema = z
  .object({
    name: z.string().trim().min(1).openapi({
      description: "The name the dashboard and the emails show. Not blank.",
      example: "Marketing site",
    }),
    domain: ProjectDomainInput.openapi({
      type: "string",
      description:
        "The site the Widget is installed on, as a URL or a hostname. It is stored normalised, as the dashboard stores it: lower case, without scheme, `www.`, port or path. Two Projects may share a domain.",
      example: "https://www.acme.com/pricing",
    }),
    widget_enabled: z.boolean().optional().openapi({
      description:
        "Whether the Widget collects Feedback on the site. Defaults to `true`.",
      example: true,
    }),
    shared_review: z.boolean().optional().openapi({
      description:
        "Whether a Reviewer sees the Feedback of the Project's other Reviewers in the Widget. Defaults to `true`.",
      example: true,
    }),
    notify_reviewer_on_reply: z.boolean().optional().openapi({
      description:
        "Whether a Reply of the team emails the Feedback's Reviewer. Defaults to `true`.",
      example: true,
    }),
    notify_reviewer_on_resolved: z.boolean().optional().openapi({
      description:
        "Whether a Feedback becoming resolved emails its Reviewer. Defaults to `false`.",
      example: false,
    }),
  })
  .strict()
  .openapi("ProjectCreate");

type ProjectCreate = z.infer<typeof ProjectCreateSchema>;

export const createProjectRoute = createApiV2Route({
  method: "post",
  path: "/projects",
  operationId: "createProject",
  tags: ["Project"],
  summary: "Create a Project",
  description:
    "Creates a Project in the token's Organization and returns it whole, with the `public_id` its Embed is configured with. Only `name` and `domain` are required; each setting left out takes the dashboard's default. The token must cover every Project of the Organization: a token restricted to some Projects answers `403` `full_project_coverage_required`. On the cloud, an Organization that holds as many Projects as its Plan allows answers `403` `plan_limit_reached`; a self-hosted instance has no ceiling.",
  scopes: ["projects:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: ProjectCreateSchema,
          example: { name: "Marketing site", domain: "https://www.acme.com" },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The Project is created. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`.",
      headers: {
        Location: {
          description: "The URL of the created Project.",
          schema: {
            type: "string",
            example: "/api/v2/projects/9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
          },
        },
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
      content: {
        "application/json": { schema: ProjectSchema, example: PROJECT_EXAMPLE },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown field, a missing or blank `name`, a `domain` that is not a valid hostname, or a setting that is not a boolean. Each faulty field is pointed at in `errors`.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token does not hold `projects:write` (`insufficient_scope`), does not cover every Project (`full_project_coverage_required`), or the Organization holds as many Projects as its Plan allows (`plan_limit_reached`, with `resource`, `limit` and `current`).",
      content: {
        "application/problem+json": { schema: PlanLimitProblemSchema },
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
  },
});

/** Creates the Project in the token's Organization, as the token. */
export function postProject(
  body: ProjectCreate,
  apiToken: AuthenticatedApiToken,
) {
  return createProject({
    organizationId: apiToken.organizationId,
    actor: { kind: "api", apiTokenId: apiToken.id },
    coversEveryProject: apiToken.coveredProjectIds === null,
    name: body.name,
    domain: body.domain,
    widgetEnabled: body.widget_enabled,
    sharedReview: body.shared_review,
    notifyReviewerOnReply: body.notify_reviewer_on_reply,
    notifyReviewerOnResolved: body.notify_reviewer_on_resolved,
  }).catch(rethrowProjectCreationRefusal);
}

function rethrowProjectCreationRefusal(error: unknown): never {
  if (error instanceof FullProjectCoverageRequiredError) {
    throw new ProblemError({
      status: 403,
      code: "full_project_coverage_required",
      detail:
        "Creating a Project requires an API token that covers every Project of the Organization. This token is restricted to a chosen list.",
    });
  }
  if (error instanceof ProjectsCeilingReachedError) {
    const { limit, current } = error.metadata;
    throw new ProblemError({
      status: 403,
      code: "plan_limit_reached",
      detail: `The Organization holds ${current} Projects, its Plan's ceiling of ${limit}. Delete a Project or upgrade the Plan.`,
      extensions: { resource: "projects", limit, current },
    });
  }
  throw error;
}

/** Where the created Project is read, for the `Location` header. */
export function projectLocation(projectId: string) {
  return `/api/v2/projects/${projectId}`;
}
