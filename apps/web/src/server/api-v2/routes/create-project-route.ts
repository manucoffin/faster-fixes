import { z } from "@hono/zod-openapi";

import {
  FullProjectCoverageRequiredError,
  ProjectsCeilingReachedError,
} from "@/app/_domains/project";
import { createProject } from "@/app/_domains/project/_services/create-project";
import { DomainSchema } from "@/app/_domains/project/_services/domain.schema";

import { type ApiCaller } from "../api-caller";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { PlanLimitProblemSchema, ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
import { rethrowProjectRefusal } from "./project-refusal";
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
    extra_origins: z
      .array(z.string())
      .optional()
      .openapi({
        description:
          "Other hosts of the same website the Widget answers on, such as a staging site, each as a URL or a hostname. An entry may hold one `*`, which stands for one or more characters other than a dot, so that `mysite-*.vercel.app` covers every preview of a site. The `*` cannot sit in the public suffix (the Public Suffix List, its private section included, so `vercel.app` is one), and the label directly under the public suffix keeps a literal part: `*.vercel.app` is refused. Checked against the `domain` sent with it: an entry the `domain` or its subdomains already cover is refused. Entries are stored normalised like `domain`, duplicates dropped in the order written, at most 3. Defaults to `[]`.",
        example: ["https://staging-agency.com", "mysite-*.vercel.app"],
      }),
    open_origins: z
      .array(z.string())
      .optional()
      .openapi({
        description:
          "Allowed origins where anyone can give Feedback without a Reviewer token, such as a preview, each as a URL or a hostname. An entry is written like an Extra origin, with at most one `*`, and must fall inside the Allowed origins: the `domain` or one of its subdomains covers it, or one Extra origin matches every host it matches, so `mysite-git-*.vercel.app` is inside `mysite-*.vercel.app` while a pattern is never inside an exact host. Subdomains are not implied: `acme.com` does not open `app.acme.com`. Entries are stored normalised like `domain`, duplicates dropped in the order written. Checked against the `domain` and `extra_origins` sent with it. Defaults to `[]`. On the cloud, it is refused on Free (`403` `plan_feature_unavailable`) and past the Plan's ceiling per Project (`403` `plan_limit_reached`). A self-hosted instance has no ceiling.",
        example: ["mysite-git-*.vercel.app"],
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
    "Creates a Project in the token's Organization and returns it whole, with the `public_id` its Embed is configured with. Only `name` and `domain` are required; each setting left out takes the dashboard's default, and `extra_origins` left out is empty. The token must cover every Project of the Organization: a token restricted to some Projects answers `403` `full_project_coverage_required`. On the cloud, an Organization that holds as many Projects as its Plan allows answers `403` `plan_limit_reached`; a self-hosted instance has no ceiling.",
  scopes: ["projects:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: ProjectCreateSchema,
          example: {
            name: "Marketing site",
            domain: "https://www.acme.com",
            extra_origins: [
              "https://staging-agency.com",
              "mysite-*.vercel.app",
            ],
          },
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
        "The body is invalid: an unknown field, a missing or blank `name`, a `domain` that is not a valid hostname, or a setting that is not a boolean. Each faulty field is pointed at in `errors`. Each refused Extra origin is pointed at as `#/extra_origins/{index}`, with `invalid_host` when it is not a host or holds more than one `*`, `wildcard_too_broad` when its `*` sits in the public suffix or leaves nothing literal directly under it, `covered_by_domain` when the `domain` or its subdomains cover it, and `too_big` on the first entry past 3. Each refused Open origin is pointed at as `#/open_origins/{index}`, with `invalid_host` when it is not a host or holds more than one `*`, and `outside_allowed_origins` when it is not inside the Allowed origins of the resulting Project. Faulty Extra origins and Open origins are reported together. Nothing is created.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        'The token does not hold `projects:write` (`insufficient_scope`), does not cover every Project (`full_project_coverage_required`), the Organization holds as many Projects as its Plan allows (`plan_limit_reached`, with `resource: "projects"`, `limit` and `current`), the Plan does not include Open origins and `open_origins` is not empty (`plan_feature_unavailable`), or `open_origins` is longer than the Plan allows per Project (`plan_limit_reached`, with `resource: "open_origins"`, `limit` and `current`). Validation errors are reported first.',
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

/**
 * Who creates the Project: a token must cover every Project, a Member must be
 * an `owner` or `admin`, as in the dashboard.
 */
function creatorOf({ actor, coveredProjectIds }: ApiCaller) {
  return actor.kind === "api"
    ? {
        actor: { kind: "api" as const, apiTokenId: actor.apiTokenId },
        coversEveryProject: coveredProjectIds === null,
      }
    : { actor: { kind: "user" as const, userId: actor.userId } };
}

/** Creates the Project in the caller's Organization, as the caller. */
export function postProject(body: ProjectCreate, caller: ApiCaller) {
  return createProject({
    organizationId: caller.organizationId,
    ...creatorOf(caller),
    name: body.name,
    domain: body.domain,
    extraOrigins: body.extra_origins,
    openOrigins: body.open_origins,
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
  rethrowProjectRefusal(error);
}

/** Where the created Project is read, for the `Location` header. */
export function projectLocation(projectId: string) {
  return `/api/v2/projects/${projectId}`;
}
