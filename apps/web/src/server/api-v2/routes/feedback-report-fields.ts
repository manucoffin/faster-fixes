import { z } from "@hono/zod-openapi";

/**
 * What a report carries, as a created and an imported Feedback both take it:
 * the import adds its own `status`, `created_at` and `attachments`.
 */
export const FEEDBACK_REPORT_FIELDS = {
  description: z.string().trim().openapi({
    description:
      "What the Reviewer reported. Required, and not blank, unless `attachments` names at least one Attachment.",
    example: "The save button does nothing.",
  }),
  page_url: z.url().openapi({
    description: "The page the Feedback is about.",
    example: "https://client.example/settings",
  }),
  selector: z.string().optional().openapi({
    description: "The CSS selector of the element the Feedback points at.",
  }),
  click_x: z.number().optional(),
  click_y: z.number().optional(),
  browser_name: z.string().optional(),
  browser_version: z.string().optional(),
  os: z.string().optional(),
  viewport_width: z.number().int().optional(),
  viewport_height: z.number().int().optional(),
  metadata: z.record(z.string(), z.unknown()).optional().openapi({
    description:
      "Page context, stored as `metadata`. An area Selection is dropped: the API creates an element Selection only.",
  }),
};

/**
 * A blank `description` with no Attachment, pointed at the field. The services
 * hold the same rule.
 */
export function refineReportDescription(
  {
    description,
    attachments = [],
  }: { description: string; attachments?: string[] },
  ctx: z.RefinementCtx,
) {
  if (attachments.length === 0 && description.length === 0) {
    ctx.addIssue({
      code: "custom",
      path: ["description"],
      message: "Write a description, or attach at least one Attachment.",
      params: { code: "blank" },
    });
  }
}
