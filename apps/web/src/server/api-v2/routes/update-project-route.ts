import { z } from "@hono/zod-openapi";

import { DomainSchema } from "@/app/_domains/project/_services/domain.schema";
import { updateProject } from "@/app/_domains/project/_services/update-project";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import { rethrowProjectRefusal } from "./project-refusal";
import { PROJECT_EXAMPLE, ProjectSchema } from "./project-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

// No field can be cleared, so `null` is refused on each. `id`, `public_id` and
// the timestamps are read-only and refused like any unknown field.
const ProjectUpdateSchema = z
  .object({
    name: z.string().trim().min(1).optional().openapi({
      description: "The name the dashboard and the emails show. Not blank.",
      example: "Marketing site",
    }),
    domain: z.string().pipe(DomainSchema).optional().openapi({
      type: "string",
      description:
        "The site the Widget is installed on, as a URL or a hostname, stored normalised. Feedback and Reviewers stay: every Reviewer link is rebuilt on the new domain with the same Reviewer token, and no Feedback link stops working. Refused on a stored Extra origin it would cover.",
      example: "https://shop.acme.com",
    }),
    extra_origins: z
      .array(z.string())
      .optional()
      .openapi({
        description:
          "Other hosts of the same website the Widget answers on, such as a staging site, each as a URL or a hostname. An entry may hold one `*`, which stands for one or more characters other than a dot, so that `mysite-*.vercel.app` covers every preview of a site. The `*` cannot sit in the public suffix (the Public Suffix List, its private section included, so `vercel.app` is one), and the label directly under the public suffix keeps a literal part: `*.vercel.app` is refused. Replaces the list whole, and `[]` empties it. Entries are stored normalised like `domain`, duplicates dropped in the order written, at most 3. An entry the `domain` or its subdomains already cover is refused. Removing an entry applies to the next Widget request, and changes no Feedback and no Reviewer token.",
        example: ["https://staging-agency.com", "mysite-*.vercel.app"],
      }),
    widget_enabled: z.boolean().optional().openapi({
      description:
        "Whether the Widget collects Feedback on the site. `false` stops it, for instance at the end of a review phase.",
      example: false,
    }),
    shared_review: z.boolean().optional().openapi({
      description:
        "Whether a Reviewer sees the Feedback of the Project's other Reviewers in the Widget.",
      example: true,
    }),
    notify_reviewer_on_reply: z.boolean().optional().openapi({
      description:
        "Whether a Reply of the team emails the Feedback's Reviewer.",
      example: true,
    }),
    notify_reviewer_on_resolved: z.boolean().optional().openapi({
      description: "Whether a Feedback becoming resolved emails its Reviewer.",
      example: false,
    }),
  })
  .strict()
  .openapi("ProjectUpdate");

type ProjectUpdate = z.infer<typeof ProjectUpdateSchema>;

export const updateProjectRoute = createApiV2Route({
  method: "patch",
  path: "/projects/{id}",
  operationId: "updateProject",
  tags: ["Project"],
  summary: "Update a Project",
  description:
    "Changes a Project with a JSON Merge Patch and returns it whole: a field absent from the body is left unchanged, and an empty body changes nothing. No field can be cleared, so `null` is refused on it. A new `domain` keeps the Project's Feedback and Reviewers: the Reviewer link follows the domain and no Reviewer token or Feedback link is invalidated. When the body holds `domain` or `extra_origins`, the Project they result in is checked before anything is written: a new `domain` that covers a stored Extra origin is refused on that entry, at its index in the stored list, unless the corrected `extra_origins` comes with it. A token restricted to some Projects may update those it covers. `application/json` is accepted as well.",
  scopes: ["projects:write"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Project.",
        example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
      }),
    }),
    body: {
      required: true,
      content: {
        "application/merge-patch+json": {
          schema: ProjectUpdateSchema,
          example: { widget_enabled: false },
        },
      },
    },
  },
  responses: {
    200: {
      description: "The Project, after the change.",
      content: {
        "application/json": {
          schema: ProjectSchema,
          example: { ...PROJECT_EXAMPLE, widget_enabled: false },
        },
      },
    },
    400: {
      description:
        "The body is invalid: an unknown or read-only field, `null` on a field, a blank `name`, a `domain` that is not a valid hostname, or a setting that is not a boolean. Each faulty field is pointed at in `errors`. Each refused Extra origin is pointed at as `#/extra_origins/{index}`, with `invalid_host` when it is not a host or holds more than one `*`, `wildcard_too_broad` when its `*` sits in the public suffix or leaves nothing literal directly under it, `covered_by_domain` when the `domain` or its subdomains cover it, and `too_big` on the first entry past 3.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: "The token does not hold `projects:write`.",
      content: problemContent,
    },
    404: {
      description: "No Project with this id among those the token covers.",
      content: problemContent,
    },
  },
});

/** Applies the patch to a covered Project, as the token, and reads it back. */
export function patchProject(
  id: string,
  body: ProjectUpdate,
  apiToken: AuthenticatedApiToken,
) {
  return updateProject({
    projectId: id,
    name: body.name,
    domain: body.domain,
    extraOrigins: body.extra_origins,
    widgetEnabled: body.widget_enabled,
    sharedReview: body.shared_review,
    notifyReviewerOnReply: body.notify_reviewer_on_reply,
    notifyReviewerOnResolved: body.notify_reviewer_on_resolved,
    actor: { kind: "api", apiTokenId: apiToken.id },
    projectIds: apiToken.projects.map((project) => project.id),
  }).catch(rethrowProjectRefusal);
}
