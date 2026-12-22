import { z } from "@hono/zod-openapi";

import type { ProjectRead } from "@/app/_domains/project";

export const ProjectSchema = z
  .object({
    id: z.string().openapi({
      description:
        "The id every v2 operation takes, as `project` in a filter or `{id}` in a path.",
      example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
    }),
    public_id: z.string().openapi({
      description:
        "The public ID the Embed is configured with, and the one v1 takes. Never accepted as `id`.",
      example: "proj_7Kq2mXa9",
    }),
    name: z.string().openapi({ example: "Marketing site" }),
    domain: z.string().openapi({
      description: "The site the Widget is installed on, normalised.",
      example: "https://www.acme.com",
    }),
    extra_origins: z.array(z.string()).openapi({
      description:
        "Other hosts of the same website the Widget answers on, such as a staging site, normalised. An entry may hold one `*`, standing for one or more characters other than a dot, as in `mysite-*.vercel.app`. The Allowed origins are the `domain`, its subdomains, these hosts and localhost. `[]` when there are none, at most 3.",
      example: ["staging-agency.com", "mysite-*.vercel.app"],
    }),
    open_origins: z.array(z.string()).openapi({
      description:
        "Allowed origins where anyone can give Feedback without a Reviewer token, normalised, written like `extra_origins`. Returned as stored: an entry left outside the Allowed origins once an Extra origin was removed is kept, and opens nothing. `[]` when there are none.",
      example: ["mysite-git-*.vercel.app"],
    }),
    widget_enabled: z.boolean().openapi({
      description: "Whether the Widget collects Feedback on the site.",
      example: true,
    }),
    shared_review: z.boolean().openapi({
      description:
        "Whether a Reviewer sees the Feedback of the Project's other Reviewers in the Widget. Off, each sees only their own.",
      example: true,
    }),
    notify_reviewer_on_reply: z.boolean().openapi({
      description:
        "Whether a Reply of the team emails the Feedback's Reviewer.",
      example: true,
    }),
    notify_reviewer_on_resolved: z.boolean().openapi({
      description: "Whether a Feedback becoming resolved emails its Reviewer.",
      example: false,
    }),
    created_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-09-14T08:00:00.000Z",
    }),
    updated_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-11-02T16:45:10.000Z",
    }),
  })
  .openapi("Project");

export type ApiV2Project = z.infer<typeof ProjectSchema>;

/** The Project the reference shows, in a read and in a list. */
export const PROJECT_EXAMPLE: ApiV2Project = {
  id: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
  public_id: "proj_7Kq2mXa9",
  name: "Marketing site",
  domain: "acme.com",
  extra_origins: ["staging-agency.com", "mysite-*.vercel.app"],
  open_origins: ["mysite-git-*.vercel.app"],
  widget_enabled: true,
  shared_review: true,
  notify_reviewer_on_reply: true,
  notify_reviewer_on_resolved: false,
  created_at: "2026-09-14T08:00:00.000Z",
  updated_at: "2026-11-02T16:45:10.000Z",
};

/** A Project in the v2 conventions, without the legacy per-Project key. */
export function serializeProject(project: ProjectRead): ApiV2Project {
  return {
    id: project.id,
    public_id: project.publicId,
    name: project.name,
    domain: project.domain,
    extra_origins: project.extraOrigins,
    open_origins: project.openOrigins,
    widget_enabled: project.widgetEnabled,
    shared_review: project.sharedReview,
    notify_reviewer_on_reply: project.notifyReviewerOnReply,
    notify_reviewer_on_resolved: project.notifyReviewerOnResolved,
    created_at: project.createdAt.toISOString(),
    updated_at: project.updatedAt.toISOString(),
  };
}
