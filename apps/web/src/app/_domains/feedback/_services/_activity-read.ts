import { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";
import { z } from "zod";

import {
  CommentAuthorKindEnum,
  CommentVisibilityEnum,
} from "../_helpers/comment-visibility";
import { FeedbackDueDateSchema } from "../_helpers/feedback-due-date";
import { FeedbackPriorityEnum } from "../_helpers/feedback-priority";
import { FeedbackStatusEnum } from "../_helpers/feedback-status";

// The Activity entry as a reader sees it, shared by the conversation of the
// dashboard and the API list: the stored data checked against its type, and
// every person or token it names given its current name and id.

export const FeedbackOriginEnum = z.enum(["widget", "video", "import", "api"]);

const TrackerEnum = z.enum(["github", "linear", "jira", "trello"]);

const CitedUserSchema = z
  .object({ id: z.string().nullable(), name: z.string() })
  .nullable();
const CitedLabelsSchema = z.array(
  z.object({ id: z.string(), name: z.string() }),
);
const CitedIssueSchema = z.object({
  tracker: TrackerEnum,
  issue: z.object({ key: z.string(), url: z.string() }),
});
const CitedAuthorSchema = z.object({
  kind: CommentAuthorKindEnum,
  id: z.string().nullable(),
  name: z.string(),
  clientName: z.string().optional(),
});

const StoredContentSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("feedback.created"),
    data: z.object({ origin: FeedbackOriginEnum }),
  }),
  z.object({
    type: z.literal("feedback.status_changed"),
    data: z.object({
      previousStatus: FeedbackStatusEnum,
      newStatus: FeedbackStatusEnum,
    }),
  }),
  z.object({
    type: z.literal("feedback.comment_deleted"),
    data: z.object({
      visibility: CommentVisibilityEnum,
      author: CitedAuthorSchema,
    }),
  }),
  z.object({
    type: z.literal("feedback.assignee_changed"),
    data: z.object({
      previousAssignee: CitedUserSchema,
      newAssignee: CitedUserSchema,
    }),
  }),
  z.object({
    type: z.literal("feedback.priority_changed"),
    data: z.object({
      previousPriority: FeedbackPriorityEnum.nullable(),
      newPriority: FeedbackPriorityEnum.nullable(),
    }),
  }),
  z.object({
    type: z.literal("feedback.due_date_changed"),
    data: z.object({
      previousDueDate: FeedbackDueDateSchema.nullable(),
      newDueDate: FeedbackDueDateSchema.nullable(),
    }),
  }),
  z.object({
    type: z.literal("feedback.labels_changed"),
    data: z.object({ added: CitedLabelsSchema, removed: CitedLabelsSchema }),
  }),
  z.object({
    type: z.literal("feedback.description_edited"),
    data: z.object({}),
  }),
  z.object({
    type: z.literal("feedback.issue_link_created"),
    data: CitedIssueSchema,
  }),
  z.object({
    type: z.literal("feedback.issue_link_removed"),
    data: CitedIssueSchema,
  }),
  z.object({
    type: z.literal("feedback.recording_removed"),
    data: z.object({}),
  }),
  z.object({
    type: z.literal("feedback.attachment_removed"),
    data: z.object({
      filename: z.string(),
      parent: z.enum(["feedback", "comment"]),
    }),
  }),
  z.object({
    type: z.literal("feedback.reply_not_needed"),
    data: z.object({}),
  }),
]);

type StoredContent = z.infer<typeof StoredContentSchema>;
type StoredCitedUser = z.infer<typeof CitedUserSchema>;
type StoredCitedAuthor = z.infer<typeof CitedAuthorSchema>;

/** The row an Activity entry read needs. */
export const activityEntryReadSelect = {
  id: true,
  feedbackId: true,
  type: true,
  data: true,
  createdAt: true,
  actorKind: true,
  actorUserId: true,
  actorReviewerId: true,
  actorTokenId: true,
  actorTracker: true,
  actorName: true,
  actorClientName: true,
} satisfies Prisma.ActivityEntrySelect;

type ActivityEntryReadRow = Prisma.ActivityEntryGetPayload<{
  select: typeof activityEntryReadSelect;
}>;

/** The records an entry names, as they are now, by id. */
type CitedRecords = {
  // A User with their Member id in the Organization, null once they left.
  users: Map<string, { name: string; memberId: string | null }>;
  reviewers: Map<string, { name: string }>;
  tokens: Map<string, { name: string }>;
};

/**
 * Activity entries as a reader of `organizationId` sees them, in the order
 * given. A person or a token keeps the name it has now while its record exists
 * and, for a User, while they are a Member; the copy kept in the entry
 * otherwise, "Deleted user" for a deleted account. The id of an Actor or of a
 * deleted Comment's author is its User, Reviewer or API token, `null` once
 * gone; an assignee is given their Member id, `null` once they left. A Label
 * keeps the id and the name stored. A User keeps the MCP client they acted
 * through, `null` for a change made in the dashboard. An entry that cannot be
 * read is left out.
 * The records cited are read in a fixed number of queries.
 */
export async function toActivityEntryReads(
  rows: ActivityEntryReadRow[],
  organizationId: string,
  db: typeof prisma = prisma,
) {
  const parsed = rows.flatMap((row) => {
    const content = StoredContentSchema.safeParse(row);
    if (!content.success) return [];
    const tracker = TrackerEnum.safeParse(row.actorTracker);
    if (row.actorKind === "tracker" && !tracker.success) return [];
    return [{ row, content: content.data, tracker: tracker.data }];
  });

  const records = await readCitedRecords(
    parsed.map(({ row, content }) => ({ row, content })),
    organizationId,
    db,
  );

  return parsed.flatMap(({ row, content, tracker }) => {
    const actor = toActorRead(row, tracker, records);
    if (!actor) return [];
    return [
      {
        id: row.id,
        feedbackId: row.feedbackId,
        createdAt: row.createdAt,
        actor,
        ...toContentRead(content, records),
      },
    ];
  });
}

export type ActivityEntryRead = Awaited<
  ReturnType<typeof toActivityEntryReads>
>[number];

async function readCitedRecords(
  entries: { row: ActivityEntryReadRow; content: StoredContent }[],
  organizationId: string,
  db: typeof prisma,
): Promise<CitedRecords> {
  const userIds = new Set<string>();
  const reviewerIds = new Set<string>();
  const tokenIds = new Set<string>();

  for (const { row, content } of entries) {
    if (row.actorUserId) userIds.add(row.actorUserId);
    if (row.actorReviewerId) reviewerIds.add(row.actorReviewerId);
    if (row.actorTokenId) tokenIds.add(row.actorTokenId);

    if (content.type === "feedback.assignee_changed") {
      const { previousAssignee, newAssignee } = content.data;
      if (previousAssignee?.id) userIds.add(previousAssignee.id);
      if (newAssignee?.id) userIds.add(newAssignee.id);
    }
    if (content.type === "feedback.comment_deleted") {
      const { author } = content.data;
      if (author.id) {
        const ids = { user: userIds, reviewer: reviewerIds, api: tokenIds };
        ids[author.kind].add(author.id);
      }
    }
  }

  const [users, reviewers, tokens] = await Promise.all([
    userIds.size === 0
      ? []
      : db.user.findMany({
          where: { id: { in: [...userIds] } },
          select: {
            id: true,
            name: true,
            members: {
              where: { organizationId },
              select: { id: true },
              take: 1,
            },
          },
        }),
    reviewerIds.size === 0
      ? []
      : db.reviewer.findMany({
          where: { id: { in: [...reviewerIds] } },
          select: { id: true, name: true },
        }),
    tokenIds.size === 0
      ? []
      : db.agentToken.findMany({
          where: { id: { in: [...tokenIds] } },
          select: { id: true, name: true },
        }),
  ]);

  return {
    users: new Map(
      users.map((user) => [
        user.id,
        { name: user.name, memberId: user.members[0]?.id ?? null },
      ]),
    ),
    reviewers: new Map(reviewers.map(({ id, name }) => [id, { name }])),
    tokens: new Map(tokens.map(({ id, name }) => [id, { name }])),
  };
}

function toActorRead(
  row: ActivityEntryReadRow,
  tracker: z.infer<typeof TrackerEnum> | undefined,
  records: CitedRecords,
) {
  const copy = row.actorName;
  switch (row.actorKind) {
    case "user":
      return {
        kind: "user" as const,
        // A Member who left keeps their User id, as on a Comment.
        id: row.actorUserId,
        name: readUserName(row.actorUserId, copy, records),
        clientName: row.actorClientName,
      };
    case "reviewer":
      return {
        kind: "reviewer" as const,
        id: row.actorReviewerId,
        name: readRecordName(records.reviewers, row.actorReviewerId, copy),
      };
    case "api":
      return {
        kind: "api" as const,
        id: row.actorTokenId,
        name: readRecordName(records.tokens, row.actorTokenId, copy),
      };
    case "tracker":
      return tracker ? { kind: "tracker" as const, tracker, name: copy } : null;
    case "system":
      return { kind: "system" as const, name: copy };
    default:
      return null;
  }
}

function toContentRead(content: StoredContent, records: CitedRecords) {
  switch (content.type) {
    case "feedback.assignee_changed":
      return {
        type: content.type,
        data: {
          previousAssignee: toAssigneeRead(
            content.data.previousAssignee,
            records,
          ),
          newAssignee: toAssigneeRead(content.data.newAssignee, records),
        },
      };
    case "feedback.comment_deleted":
      return {
        type: content.type,
        data: {
          visibility: content.data.visibility,
          author: toAuthorRead(content.data.author, records),
        },
      };
    default:
      return content;
  }
}

/** An assignee as a Member: their Member id, `null` once they left. */
function toAssigneeRead(assignee: StoredCitedUser, records: CitedRecords) {
  if (!assignee) return null;
  const user = assignee.id ? records.users.get(assignee.id) : undefined;
  return {
    memberId: user?.memberId ?? null,
    name: readUserName(assignee.id, assignee.name, records),
  };
}

function toAuthorRead(author: StoredCitedAuthor, records: CitedRecords) {
  switch (author.kind) {
    case "user": {
      const exists = author.id !== null && records.users.has(author.id);
      return {
        kind: author.kind,
        id: exists ? author.id : null,
        name: readUserName(author.id, author.name, records),
        clientName: author.clientName ?? null,
      };
    }
    case "reviewer":
    case "api": {
      const byKind = { reviewer: records.reviewers, api: records.tokens };
      const found = author.id ? byKind[author.kind].get(author.id) : undefined;
      return {
        kind: author.kind,
        id: found ? author.id : null,
        name: found?.name ?? author.name,
      };
    }
  }
}

/** The current name of a User while they are a Member, the kept copy otherwise. */
function readUserName(
  userId: string | null,
  copy: string,
  records: CitedRecords,
) {
  const user = userId ? records.users.get(userId) : undefined;
  return user?.memberId ? user.name : copy;
}

function readRecordName(
  map: Map<string, { name: string }>,
  id: string | null,
  copy: string,
) {
  return (id ? map.get(id)?.name : undefined) ?? copy;
}
