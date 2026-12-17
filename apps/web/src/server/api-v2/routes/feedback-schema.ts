import { z } from "@hono/zod-openapi";

import {
  buildFeedbackDashboardUrl,
  buildFeedbackLinkUrl,
  FEEDBACK_PRIORITIES,
  FeedbackStatusEnum,
  type GetFeedbackOutput,
} from "@/app/_domains/feedback";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { AttachmentSchema, serializeAttachment } from "./attachment-schema";

const ISO_TIMESTAMP_DESCRIPTION = "ISO 8601, UTC.";

/** `{ id, name }` of the Project a resource belongs to, saving a call. */
export const ProjectSummarySchema = z
  .object({
    id: z.string().openapi({ example: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f" }),
    name: z.string().openapi({ example: "Marketing site" }),
  })
  .openapi("ProjectSummary");

/** `{ id, name }` of the Reviewer who gave a Feedback, saving a call. */
export const ReviewerSummarySchema = z
  .object({
    id: z.string().openapi({ example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e" }),
    name: z.string().openapi({ example: "Dana" }),
  })
  .openapi("ReviewerSummary");

const SelectionSchema = z
  .object({
    start_ms: z.number().int().openapi({
      description: "Where the Selection starts in the Video, in milliseconds.",
    }),
    end_ms: z.number().int().nullable().openapi({
      description: "Where it ends; `null` for an instant.",
    }),
    point: z
      .object({ x: z.number(), y: z.number() })
      .nullable()
      .openapi({ description: "A point on the frame, normalized 0 to 1." }),
    area: z
      .object({
        x: z.number(),
        y: z.number(),
        width: z.number(),
        height: z.number(),
      })
      .nullable()
      .openapi({ description: "An area on the frame, normalized 0 to 1." }),
  })
  .openapi("FeedbackSelection", {
    description:
      "Where a video Feedback points: a time range or an instant, and optionally a point or an area of the frame.",
  });

const DiagnosticTrailSchema = z
  .object({
    console: z.array(
      z.object({
        level: z.string().openapi({ example: "error" }),
        message: z.string(),
        occurred_at: z.string().nullable().openapi({
          description: ISO_TIMESTAMP_DESCRIPTION,
        }),
        count: z.number().int().openapi({
          description:
            "How many consecutive identical messages this entry stands for.",
        }),
      }),
    ),
    network: z.array(
      z.object({
        method: z.string().openapi({ example: "POST" }),
        url: z.string(),
        status: z.number().int(),
        duration_ms: z.number(),
        occurred_at: z.string().nullable().openapi({
          description: ISO_TIMESTAMP_DESCRIPTION,
        }),
      }),
    ),
    left_out: z
      .object({ console: z.number().int(), network: z.number().int() })
      .nullable()
      .openapi({
        description:
          "Entries left out of each stream to keep the trail within its budget.",
      }),
  })
  .openapi("DiagnosticTrail", {
    description:
      "The console messages and network requests the Widget captured on the page.",
  });

const RecordingStepSchema = z.object({
  type: z.string().openapi({
    description:
      "`load`, `click`, `input`, `select`, `submit`, `navigation`, `scroll`, `resize` or `selection`. Ignore a value you do not know.",
    example: "click",
  }),
  occurred_at: z.string().nullable().openapi({
    description: ISO_TIMESTAMP_DESCRIPTION,
  }),
  offset_ms: z.number().openapi({
    description: "Zero or negative, relative to the end of the Recording.",
  }),
  label: z.string().nullable(),
  selector: z.string().nullable(),
  detail: z.string().nullable(),
  gap_ms: z.number().nullable().openapi({
    description:
      "On a narrated Recording's load after the first: the milliseconds not recorded before it. `null` otherwise.",
  }),
});

const RecordingSchema = z
  .object({
    form: z.enum(["automatic", "narrated"]).openapi({
      description:
        "`automatic`: the page's last moments before the Selection. `narrated`: a Recording the Reviewer narrated, the subject of the Feedback.",
    }),
    duration_ms: z.number().int(),
    readable: z.boolean().openapi({
      description:
        "`false` when the file could not be read; `steps` is then empty.",
    }),
    started_at: z.string().nullable().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
    }),
    ended_at: z.string().nullable().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
    }),
    steps: z.array(RecordingStepSchema),
    url: z.string().openapi({
      description: "A signed, short-lived link to the Recording's events file.",
    }),
    transcript: z
      .object({
        state: z.string().openapi({
          description:
            "`pending`, `ready`, `empty` or `unavailable`. Ignore a value you do not know.",
        }),
        language: z.string().nullable(),
        sentences: z.array(
          z.object({
            text: z.string(),
            started_at: z.string().nullable().openapi({
              description: ISO_TIMESTAMP_DESCRIPTION,
            }),
            ended_at: z.string().nullable().openapi({
              description: ISO_TIMESTAMP_DESCRIPTION,
            }),
          }),
        ),
      })
      .nullable()
      .openapi({
        description:
          "The transcript of a narrated Recording; `null` on an automatic one or when the instance does not transcribe.",
      }),
  })
  .openapi("FeedbackRecording", {
    description: "The Recording of the Feedback, with its steps.",
  });

export const FeedbackSchema = z
  .object({
    id: z.string().openapi({ example: "11111111-1111-4111-8111-111111111111" }),
    // Rebuilt on this zod: the domain's enum lacks the `openapi` extension.
    status: z.enum(FeedbackStatusEnum.options).openapi({
      description:
        "The Status. Ignore a value you do not know: more may be added.",
      example: "new",
    }),
    description: z.string().openapi({
      description: "What the Reviewer wrote.",
      example: "The save button does nothing.",
    }),
    project: ProjectSummarySchema,
    reviewer: ReviewerSummarySchema,
    video_id: z.string().nullable().openapi({
      description: "The Video of a video Feedback; `null` on a page Feedback.",
    }),
    page_url: z.string().nullable().openapi({
      description: "The page of a page Feedback; `null` on a video Feedback.",
    }),
    selection: SelectionSchema.nullable(),
    selector: z.string().nullable().openapi({
      description: "The CSS selector of the element the Reviewer pointed at.",
    }),
    click_x: z.number().nullable(),
    click_y: z.number().nullable(),
    viewport_width: z.number().int().nullable(),
    viewport_height: z.number().int().nullable(),
    browser_name: z.string().nullable(),
    browser_version: z.string().nullable(),
    os: z.string().nullable(),
    screenshot_url: z.string().nullable().openapi({
      description: "A signed, short-lived link to the Screenshot.",
    }),
    metadata: z.record(z.string(), z.unknown()).nullable().openapi({
      description:
        "The page context the Widget captured, as it sent it. `null` on a video Feedback.",
    }),
    diagnostic_trail: DiagnosticTrailSchema.nullable(),
    custom_metadata: z
      .record(
        z.string(),
        z.union([z.string(), z.number(), z.boolean()]).nullable(),
      )
      .nullable()
      .openapi({
        description:
          "The key/value pairs the host site declared, keys as declared. `null` on a video Feedback.",
      }),
    recording: RecordingSchema.nullable(),
    attachments: z.array(AttachmentSchema).openapi({
      description:
        "The files the Feedback was submitted with, oldest first, each with a signed `url` valid 5 minutes. Empty when there is none. Those of its Comments are on each Comment.",
    }),
    assignee: z.string().nullable().openapi({
      description:
        "The id of the Member who handles the Feedback, as `listMembers` gives it; `null` when nobody does. Internal to the team: a Reviewer never sees it.",
      example: null,
    }),
    labels: z.array(z.string()).openapi({
      description:
        "The ids of the Labels the team put on the Feedback, as `listLabels` gives them; empty when there is none. Their order means nothing. Internal to the team: a Reviewer never sees them.",
      example: [],
    }),
    priority: z.enum(FEEDBACK_PRIORITIES).nullable().openapi({
      description:
        "How urgent the team judges the Feedback, most urgent first: `urgent`, `high`, `medium` or `low`; `null` when it has none. Independent of the order of its column on the board. Internal to the team: a Reviewer never sees it.",
      example: null,
    }),
    due_date: z.string().nullable().openapi({
      format: "date",
      description:
        "The day the team means to finish the Feedback by, as `YYYY-MM-DD`; `null` when it has none. A calendar date with no time and no time zone: it reads the same everywhere. Internal to the team: a Reviewer never sees it.",
      example: null,
    }),
    awaiting_reply: z.boolean().openapi({
      description:
        "`true` when the Reviewer replied and the team has not answered yet. Ends with a Reply from the team, with `awaiting_reply: false` on an update, or when the Feedback becomes `resolved` or `archived`.",
      example: false,
    }),
    awaiting_reply_since: z
      .string()
      .nullable()
      .openapi({
        description: `When the oldest unanswered Reply of the Reviewer was written; \`null\` when the Feedback is not Awaiting reply. ${ISO_TIMESTAMP_DESCRIPTION}`,
        example: null,
      }),
    feedback_link: z.string().nullable().openapi({
      description:
        "The Feedback link: a secret URL where the Reviewer reads the Replies and answers, with no account. Returned only to a token holding `comments:reply`; `null` for any other token, for a video Feedback and for an imported Feedback.",
      example: null,
    }),
    dashboard_url: z.string().openapi({
      description:
        "The link that opens the Feedback in the dashboard, for a Member: the inbox for a page Feedback, the Video page for a video Feedback. A Member must sign in to follow it.",
      example:
        "https://www.faster-fixes.com/inbox?feedbackId=11111111-1111-4111-8111-111111111111",
    }),
    created_at: z.string().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
      example: "2026-11-04T09:12:33.000Z",
    }),
    updated_at: z.string().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
      example: "2026-11-05T14:02:10.000Z",
    }),
  })
  .openapi("Feedback");

export type ApiV2Feedback = z.infer<typeof FeedbackSchema>;

/** An epoch-milliseconds instant as ISO 8601; `null` when it is not one. */
function toIsoTimestamp(epochMs: unknown): string | null {
  if (typeof epochMs !== "number" || !Number.isFinite(epochMs)) return null;
  const date = new Date(epochMs);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

type DomainItem = GetFeedbackOutput["item"];

function serializeDiagnosticTrail(
  trail: DomainItem["diagnosticTrail"],
): ApiV2Feedback["diagnostic_trail"] {
  if (!trail) return null;
  return {
    console: trail.console.map((entry) => ({
      level: entry.level,
      message: entry.message,
      occurred_at: toIsoTimestamp(entry.timestamp),
      count: entry.count ?? 1,
    })),
    network: trail.network.map((entry) => ({
      method: entry.method,
      url: entry.url,
      status: entry.status,
      duration_ms: entry.duration,
      occurred_at: toIsoTimestamp(entry.timestamp),
    })),
    left_out: trail.leftOut ?? null,
  };
}

function serializeRecording(
  recording: DomainItem["recording"],
): ApiV2Feedback["recording"] {
  if (!recording) return null;
  return {
    form: recording.form,
    duration_ms: recording.durationMs,
    readable: recording.readable,
    started_at: toIsoTimestamp(recording.startedAt),
    ended_at: toIsoTimestamp(recording.endedAt),
    steps: recording.steps.map((step) => ({
      type: step.type,
      occurred_at: toIsoTimestamp(step.timestamp),
      offset_ms: step.offsetMs,
      label: step.label,
      selector: step.selector,
      detail: step.detail,
      gap_ms: step.gapMs ?? null,
    })),
    url: recording.url,
    transcript: recording.transcript
      ? {
          state: recording.transcript.state,
          language: recording.transcript.language,
          sentences: recording.transcript.sentences.map((sentence) => ({
            text: sentence.text,
            started_at: toIsoTimestamp(sentence.startedAt),
            ended_at: toIsoTimestamp(sentence.endedAt),
          })),
        }
      : null,
  };
}

type SerializeFeedbackOptions = {
  /** The token holds `comments:reply`: it may write as the Reviewer's peer. */
  withFeedbackLink: boolean;
  /** The instance URL of `dashboard_url`, for a caller that reads no environment. */
  baseUrl?: string;
};

/**
 * One Feedback in the v2 `Feedback` shape: every field the v1 serializer
 * publishes, in `snake_case`, with the Project and Reviewer summaries,
 * Awaiting reply and, for a token that may reply, the Feedback link.
 */
export function serializeFeedback(
  {
    item,
    project,
    reviewer,
    assignee,
    labels,
    priority,
    dueDate,
    updatedAt,
    awaitingReplySince,
    feedbackLinkParts,
    attachments,
  }: Pick<
    GetFeedbackOutput,
    | "assignee"
    | "attachments"
    | "dueDate"
    | "item"
    | "labels"
    | "priority"
    | "project"
    | "reviewer"
    | "updatedAt"
    | "awaitingReplySince"
    | "feedbackLinkParts"
  >,
  { withFeedbackLink, baseUrl }: SerializeFeedbackOptions,
): ApiV2Feedback {
  return {
    id: item.id,
    status: FeedbackStatusEnum.parse(item.status),
    description: item.description,
    project,
    reviewer,
    video_id: item.videoId,
    page_url: item.pageUrl,
    selection: item.selection
      ? {
          start_ms: item.selection.startMs,
          end_ms: item.selection.endMs,
          point: item.selection.point,
          area: item.selection.area,
        }
      : null,
    selector: item.selector,
    click_x: item.clickX,
    click_y: item.clickY,
    viewport_width: item.viewportWidth,
    viewport_height: item.viewportHeight,
    browser_name: item.browserName,
    browser_version: item.browserVersion,
    os: item.os,
    screenshot_url: item.screenshotUrl,
    metadata: item.metadata,
    diagnostic_trail: serializeDiagnosticTrail(item.diagnosticTrail),
    custom_metadata: item.customMetadata,
    recording: serializeRecording(item.recording),
    attachments: attachments.map(serializeAttachment),
    assignee: assignee?.id ?? null,
    labels: labels.map((label) => label.id),
    priority,
    due_date: dueDate,
    awaiting_reply: awaitingReplySince != null,
    awaiting_reply_since: awaitingReplySince?.toISOString() ?? null,
    feedback_link:
      withFeedbackLink && feedbackLinkParts
        ? buildFeedbackLinkUrl(feedbackLinkParts)
        : null,
    dashboard_url: buildFeedbackDashboardUrl(item, { baseUrl }),
    created_at: item.createdAt.toISOString(),
    updated_at: updatedAt.toISOString(),
  };
}

/** `serializeFeedback` for what `apiToken` may read. */
export function feedbackSerializerFor(apiToken: AuthenticatedApiToken) {
  const options = {
    withFeedbackLink: hasApiTokenScope(apiToken.scopes, "comments:reply"),
  };
  return (feedback: Parameters<typeof serializeFeedback>[0]) =>
    serializeFeedback(feedback, options);
}
