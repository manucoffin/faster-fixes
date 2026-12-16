import { z } from "zod";

import {
  createFeedbackBatchRoute,
  FEEDBACK_BATCH_MAX_ITEMS,
  importFeedbackBatch,
} from "../../routes/create-feedback-batch-route";
import { feedbackSerializerFor } from "../../routes/feedback-schema";
import { ProblemError } from "../../problem-error";
import {
  DEFAULT_PROJECT_PARAMETER,
  resolveProjectFilter,
} from "../default-project";
import { defineMcpTool } from "../define-mcp-tool";
import { mcpStatusInput } from "../mcp-status-input";

/** An item of the import, as `createFeedbackBatch` takes it, with no Attachments. */
const FeedbackItemInput = z
  .object({
    description: z
      .string()
      .trim()
      .min(1)
      .describe("What the Reviewer reported. Required, and not blank."),
    page_url: z.url().describe("The page the Feedback is about."),
    status: mcpStatusInput
      .optional()
      .describe(
        "The Status to import it with: `new` (the default), `in_progress`, `resolved` or `archived`. `closed` is read as `archived`.",
      ),
    selector: z
      .string()
      .optional()
      .describe("The CSS selector of the element the Feedback points at."),
    click_x: z.number().optional(),
    click_y: z.number().optional(),
    browser_name: z.string().optional(),
    browser_version: z.string().optional(),
    os: z.string().optional(),
    viewport_width: z.number().int().optional(),
    viewport_height: z.number().int().optional(),
    created_at: z.iso
      .datetime()
      .optional()
      .describe(
        "ISO 8601. The date the source tool recorded, kept on migration. Defaults to now.",
      ),
    metadata: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(
        "Key and value pairs from the source tool, such as its own id.",
      ),
  })
  .strict();

/** No Project named and no default to fill it: `project` is required. */
function missingProjectProblem() {
  return new ProblemError({
    status: 400,
    code: "validation_failed",
    detail: "The arguments are invalid. See each faulty one below.",
    errors: [
      {
        pointer: "project",
        code: "required",
        detail: `Name the Project to import into, or set a default Project with \`?${DEFAULT_PROJECT_PARAMETER}=\` in the MCP server's URL.`,
      },
    ],
  });
}

export const createFeedbacksTool = defineMcpTool({
  name: "create_feedbacks",
  description: [
    `Imports 1 to ${FEEDBACK_BATCH_MAX_ITEMS} Feedback into one Project, all or nothing, for example to migrate a client from another tool (BugHerd, Marker.io, Userback).`,
    "A faulty item rejects the whole import and is named in the error. An import publishes no Webhook event and opens no issue in a Tracker.",
    "`source` tags the origin in each item's metadata; `reviewer_name` groups the items under one Reviewer.",
    "Answers the created Feedback as JSON, in the order sent.",
  ].join(" "),
  operation: createFeedbackBatchRoute,
  hints: {},
  input: z
    .object({
      project: z
        .string()
        .min(1)
        .optional()
        .describe(
          "A Project `id`, from `list_projects`. Required unless the server's URL sets a default Project, which it replaces for this call.",
        ),
      feedbacks: z
        .array(FeedbackItemInput)
        .min(1)
        .max(FEEDBACK_BATCH_MAX_ITEMS)
        .describe(
          `1 to ${FEEDBACK_BATCH_MAX_ITEMS} Feedback, imported together or not at all.`,
        ),
      reviewer_name: z
        .string()
        .trim()
        .min(1)
        .max(100)
        .optional()
        .describe(
          "The Reviewer the items are attributed to, created when the Project has none of that name. Defaults to `Imported feedback`.",
        ),
      source: z
        .string()
        .trim()
        .min(1)
        .max(50)
        .optional()
        .describe(
          "The tool the items come from, such as `bugherd`, stored in each item's `metadata.source`.",
        ),
    })
    .strict(),
  call: async (
    { project, feedbacks, reviewer_name, source },
    { caller, defaultProject },
  ) => {
    const target = resolveProjectFilter(project, defaultProject, caller);
    if (!target) throw missingProjectProblem();

    const created = await importFeedbackBatch(
      { project: target, reviewer_name, source, items: feedbacks },
      caller,
    );
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(created.map(feedbackSerializerFor(caller))),
        },
      ],
    };
  },
});
