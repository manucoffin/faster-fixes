import { z } from "@hono/zod-openapi";

import {
  FEEDBACK_PRIORITIES,
  FeedbackStatusEnum,
  type ListActivityOutput,
} from "@/app/_domains/feedback";

import {
  ActorSchema,
  CommentVisibilitySchema,
  serializeActor,
} from "./comment-schema";
import { ProjectSummarySchema } from "./feedback-schema";

type ActivityListItem = ListActivityOutput["items"][number];

const ISO_TIMESTAMP_DESCRIPTION = "ISO 8601, UTC.";

/** The fields every entry carries, whatever its `type`. */
const entryFields = {
  id: z.string().openapi({ example: "5b7d9f1a-3c5e-4a7c-9e1b-6d8f0a2c4e6a" }),
  feedback_id: z.string().openapi({
    description: "The Feedback the change was made to.",
    example: "11111111-1111-4111-8111-111111111111",
  }),
  project: ProjectSummarySchema,
  actor: ActorSchema,
  created_at: z.string().openapi({
    description: `When the change was made, ${ISO_TIMESTAMP_DESCRIPTION}`,
    example: "2026-11-05T14:02:10.000Z",
  }),
};

/** One variant of the entry, named `name`, for `type` and its `changes`. */
function entryVariant<const T extends string, C extends z.ZodType>(
  name: string,
  type: T,
  changes: C,
  description: string,
) {
  return z
    .object({
      id: entryFields.id,
      type: z.literal(type),
      feedback_id: entryFields.feedback_id,
      project: entryFields.project,
      actor: entryFields.actor,
      changes,
      created_at: entryFields.created_at,
    })
    .openapi(name, { description });
}

const NO_CHANGES = z.object({}).strict().openapi({
  description: "Empty: the type says everything.",
});

// Rebuilt on this zod: the domain's enums lack the `openapi` extension.
const StatusSchema = z.enum(FeedbackStatusEnum.options);
const PrioritySchema = z.enum(FEEDBACK_PRIORITIES).nullable();
const DueDateSchema = z.string().nullable().openapi({
  format: "date",
  description: "`YYYY-MM-DD`, or `null` when there was none.",
});

const AssigneeSchema = z
  .object({
    id: z.string().nullable().openapi({
      description:
        "The id of the Member, as `assignee` takes it on a Feedback; `null` once they left the Organization.",
      example: "4f6a8b0c-2d4e-4f6a-8b0c-2d4e6f8a0b1c",
    }),
    name: z.string().openapi({
      description:
        "Their current name while they are a Member; otherwise the name kept when the change was made, `Deleted user` for a deleted account.",
      example: "Alex Martin",
    }),
  })
  .nullable()
  .openapi("ActivityAssignee");

const ActivityLabelSchema = z
  .object({
    id: z.string().openapi({
      description: "The id of the Label, kept after it is deleted.",
      example: "8a0c2e4f-6b8d-4f0a-9c2e-4f6a8b0c2d4e",
    }),
    name: z.string().openapi({
      description: "The name the Label had when the change was made.",
      example: "Checkout",
    }),
  })
  .openapi("ActivityLabel");

const IssueLinkChangesSchema = z
  .object({
    tracker: z.enum(["github", "linear", "jira", "trello"]),
    issue: z.object({
      key: z.string().openapi({
        description: "The key the Tracker shows: `#12`, `ENG-4`, a card link.",
        example: "ENG-4",
      }),
      url: z
        .string()
        .openapi({ example: "https://linear.app/acme/issue/ENG-4" }),
    }),
  })
  .openapi("ActivityIssueLinkChanges");

const ActivityEntryVariants = [
  entryVariant(
    "ActivityFeedbackCreated",
    "feedback.created",
    z.object({
      origin: z.enum(["widget", "video", "import", "api"]).openapi({
        description:
          "Where the Feedback came from: the Widget, a Video, an import or the API.",
      }),
    }),
    "A Feedback was created.",
  ),
  entryVariant(
    "ActivityStatusChanged",
    "feedback.status_changed",
    z.object({ from: StatusSchema, to: StatusSchema }),
    "The Status changed.",
  ),
  entryVariant(
    "ActivityAssigneeChanged",
    "feedback.assignee_changed",
    z.object({ from: AssigneeSchema, to: AssigneeSchema }),
    "The assignee changed. `null` when nobody was, or is, assigned.",
  ),
  entryVariant(
    "ActivityPriorityChanged",
    "feedback.priority_changed",
    z.object({ from: PrioritySchema, to: PrioritySchema }),
    "The Priority changed. `null` when there was, or is, none.",
  ),
  entryVariant(
    "ActivityDueDateChanged",
    "feedback.due_date_changed",
    z.object({ from: DueDateSchema, to: DueDateSchema }),
    "The due date changed.",
  ),
  entryVariant(
    "ActivityLabelsChanged",
    "feedback.labels_changed",
    z.object({
      added: z.array(ActivityLabelSchema),
      removed: z.array(ActivityLabelSchema),
    }),
    "Labels were added to the Feedback or removed from it.",
  ),
  entryVariant(
    "ActivityDescriptionEdited",
    "feedback.description_edited",
    NO_CHANGES,
    "The description was edited. Read the Feedback for the new one.",
  ),
  entryVariant(
    "ActivityIssueLinkCreated",
    "feedback.issue_link_created",
    IssueLinkChangesSchema,
    "The Feedback was linked to an Issue of a Tracker.",
  ),
  entryVariant(
    "ActivityIssueLinkRemoved",
    "feedback.issue_link_removed",
    IssueLinkChangesSchema,
    "The link to an Issue of a Tracker was removed.",
  ),
  entryVariant(
    "ActivityRecordingRemoved",
    "feedback.recording_removed",
    NO_CHANGES,
    "The Recording of the Feedback was removed.",
  ),
  entryVariant(
    "ActivityAttachmentRemoved",
    "feedback.attachment_removed",
    z.object({
      filename: z.string().openapi({ example: "invoice.pdf" }),
      parent: z.enum(["feedback", "comment"]).openapi({
        description: "Whether the file was on the Feedback or on a Comment.",
      }),
    }),
    "An Attachment was removed.",
  ),
  entryVariant(
    "ActivityCommentDeleted",
    "feedback.comment_deleted",
    z.object({ visibility: CommentVisibilitySchema, author: ActorSchema }),
    "A Comment was deleted. Its text is never returned.",
  ),
  entryVariant(
    "ActivityReplyNotNeeded",
    "feedback.reply_not_needed",
    NO_CHANGES,
    "A Member chose that the Reviewer's message needs no reply.",
  ),
] as const;

export const ActivityEntrySchema = z
  .discriminatedUnion("type", [...ActivityEntryVariants])
  .openapi("ActivityEntry", {
    description:
      "One change to a Feedback: what changed in `changes`, whose shape depends on `type`, which Actor made it, and when. Never edited. Ignore a `type` you do not know: more may be added.",
  });

export type ApiV2ActivityEntry = z.infer<typeof ActivityEntrySchema>;

type ApiV2ActivityEntryType = ApiV2ActivityEntry["type"];

/** Every entry type this version publishes. */
export const ACTIVITY_ENTRY_TYPES = ActivityEntryVariants.map(
  (variant) => variant.shape.type.value,
) as [ApiV2ActivityEntryType, ...ApiV2ActivityEntryType[]];

/** The entry the reference shows. */
export const ACTIVITY_ENTRY_EXAMPLE: ApiV2ActivityEntry = {
  id: "5b7d9f1a-3c5e-4a7c-9e1b-6d8f0a2c4e6a",
  type: "feedback.status_changed",
  feedback_id: "11111111-1111-4111-8111-111111111111",
  project: {
    id: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
    name: "Marketing site",
  },
  actor: {
    type: "user",
    user: { id: "7a9c1e3f-5b7d-4f9a-8c2e-0b4d6f8a1c3e", name: "Alex Martin" },
    client: { name: "Claude Code" },
  },
  changes: { from: "new", to: "resolved" },
  created_at: "2026-11-05T14:02:10.000Z",
};

function toAssignee(
  assignee: { memberId: string | null; name: string } | null,
) {
  return assignee && { id: assignee.memberId, name: assignee.name };
}

function serializeChanges(
  entry: ActivityListItem,
): Pick<ApiV2ActivityEntry, "type" | "changes"> {
  switch (entry.type) {
    case "feedback.status_changed":
      return {
        type: entry.type,
        changes: { from: entry.data.previousStatus, to: entry.data.newStatus },
      };
    case "feedback.assignee_changed":
      return {
        type: entry.type,
        changes: {
          from: toAssignee(entry.data.previousAssignee),
          to: toAssignee(entry.data.newAssignee),
        },
      };
    case "feedback.priority_changed":
      return {
        type: entry.type,
        changes: {
          from: entry.data.previousPriority,
          to: entry.data.newPriority,
        },
      };
    case "feedback.due_date_changed":
      return {
        type: entry.type,
        changes: {
          from: entry.data.previousDueDate,
          to: entry.data.newDueDate,
        },
      };
    case "feedback.comment_deleted":
      return {
        type: entry.type,
        changes: {
          visibility: entry.data.visibility,
          author: serializeActor(entry.data.author),
        },
      };
    case "feedback.labels_changed":
      return {
        type: entry.type,
        changes: {
          added: entry.data.added.map(({ id, name }) => ({ id, name })),
          removed: entry.data.removed.map(({ id, name }) => ({ id, name })),
        },
      };
    case "feedback.issue_link_created":
    case "feedback.issue_link_removed":
      return {
        type: entry.type,
        changes: {
          tracker: entry.data.tracker,
          issue: { key: entry.data.issue.key, url: entry.data.issue.url },
        },
      };
    case "feedback.attachment_removed":
      return {
        type: entry.type,
        changes: {
          filename: entry.data.filename,
          parent: entry.data.parent,
        },
      };
    case "feedback.created":
      return { type: entry.type, changes: { origin: entry.data.origin } };
    case "feedback.description_edited":
    case "feedback.recording_removed":
    case "feedback.reply_not_needed":
      return { type: entry.type, changes: {} };
  }
}

/** An Activity entry in the v2 conventions. */
export function serializeActivityEntry(
  entry: ActivityListItem,
): ApiV2ActivityEntry {
  return {
    id: entry.id,
    feedback_id: entry.feedbackId,
    project: { id: entry.project.id, name: entry.project.name },
    actor: serializeActor(entry.actor),
    ...serializeChanges(entry),
    created_at: entry.createdAt.toISOString(),
  } as ApiV2ActivityEntry;
}
