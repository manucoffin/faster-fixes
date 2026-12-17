import { z } from "@hono/zod-openapi";

import type { CommentRead } from "@/app/_domains/feedback";

import { AttachmentSchema, serializeAttachment } from "./attachment-schema";

const ISO_TIMESTAMP_DESCRIPTION = "ISO 8601, UTC.";

const GONE_RECORD_DESCRIPTION =
  "`null` once the record is gone; `name` is then the name kept when the change was made.";

/** `{ id, name }` of the record behind an Actor, `id` null once it is gone. */
function actorRecordSchema(
  name: string,
  example: { id: string; name: string },
) {
  return z
    .object({
      id: z.string().nullable().openapi({
        description: GONE_RECORD_DESCRIPTION,
        example: example.id,
      }),
      name: z.string().openapi({ example: example.name }),
    })
    .openapi(name);
}

const UserActorSchema = z
  .object({
    type: z.literal("user"),
    user: actorRecordSchema("ActorUser", {
      id: "7a9c1e3f-5b7d-4f9a-8c2e-0b4d6f8a1c3e",
      name: "Alex Martin",
    }),
    client: z
      .object({
        name: z.string().openapi({
          description: "The name the MCP client gave itself.",
          example: "Claude Code",
        }),
      })
      .nullable()
      .openapi("ActorClient", {
        description:
          "The MCP client the Member acted through, kept as it was when the change was made. `null` for a change made in the dashboard.",
      }),
  })
  .openapi("UserActor", {
    description:
      "A Member of the Organization, in the dashboard or through an MCP connection.",
  });

const ReviewerActorSchema = z
  .object({
    type: z.literal("reviewer"),
    reviewer: actorRecordSchema("ActorReviewer", {
      id: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
      name: "Dana",
    }),
  })
  .openapi("ReviewerActor", { description: "The Reviewer of the Feedback." });

const ApiActorSchema = z
  .object({
    type: z.literal("api"),
    token: actorRecordSchema("ActorToken", {
      id: "2c4e6a8b-0d1f-4b3c-9e5a-7f9b1d3e5a7c",
      name: "Release bot",
    }),
  })
  .openapi("ApiActor", { description: "A caller of the API, by its token." });

const TrackerActorSchema = z
  .object({
    type: z.literal("tracker"),
    tracker: z.enum(["github", "linear", "jira", "trello"]).openapi({
      description: "The Tracker whose sync made the change.",
      example: "linear",
    }),
  })
  .openapi("TrackerActor", {
    description: "A Tracker sync. Never the author of a Comment.",
  });

const SystemActorSchema = z
  .object({ type: z.literal("system") })
  .openapi("SystemActor", {
    description: "Faster Fixes itself. Never the author of a Comment.",
  });

/** Who or what made a change, polymorphic on `type`. */
export const ActorSchema = z
  .discriminatedUnion("type", [
    UserActorSchema,
    ReviewerActorSchema,
    ApiActorSchema,
    TrackerActorSchema,
    SystemActorSchema,
  ])
  .openapi("Actor", {
    description:
      "Who or what made a change: a Member (`user`), the Reviewer (`reviewer`), an API token (`api`), a Tracker sync (`tracker`) or Faster Fixes itself (`system`).",
  });

export type ApiV2Actor = z.infer<typeof ActorSchema>;

export const CommentVisibilitySchema = z
  .enum(["internal", "reviewer"])
  .openapi("CommentVisibility", {
    description:
      "`internal` for an Internal note, read by the Organization alone; `reviewer` for a Reply, also read by the Feedback's Reviewer.",
    example: "internal",
  });

export const CommentSchema = z
  .object({
    id: z.string().openapi({ example: "6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f" }),
    feedback_id: z.string().openapi({
      example: "11111111-1111-4111-8111-111111111111",
    }),
    visibility: CommentVisibilitySchema,
    body: z.string().openapi({
      description:
        "Markdown, as written. 10,000 characters at most. Empty when the Comment carries Attachments and no text.",
      example: "Fixed in `checkout/save.ts`: the handler awaited nothing.",
    }),
    author: ActorSchema,
    attachments: z.array(AttachmentSchema).openapi({
      description:
        "The files of the Comment, oldest first, each with a signed `url` that works for 5 minutes. Empty when there is none.",
    }),
    edited_at: z
      .string()
      .nullable()
      .openapi({
        description: `When the body was last edited, ${ISO_TIMESTAMP_DESCRIPTION} \`null\` when never.`,
        example: null,
      }),
    notified_at: z
      .string()
      .nullable()
      .openapi({
        description: `When the Reviewer notification carrying this Reply was handed to the mailer, ${ISO_TIMESTAMP_DESCRIPTION} \`null\` otherwise: always on an Internal note and on a Reply of the Reviewer, and on a Reply whose email is pending, was not sent or was asked to be silent with \`notify: false\`. No delivery is tracked beyond the mailer.`,
        example: null,
      }),
    created_at: z.string().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
      example: "2026-11-04T10:02:11.000Z",
    }),
    updated_at: z.string().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
      example: "2026-11-04T10:02:11.000Z",
    }),
  })
  .openapi("Comment");

export type ApiV2Comment = z.infer<typeof CommentSchema>;

/** The Comment the reference shows, in a read and in a list. */
export const COMMENT_EXAMPLE: ApiV2Comment = {
  id: "6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f",
  feedback_id: "11111111-1111-4111-8111-111111111111",
  visibility: "internal",
  body: "Fixed in `checkout/save.ts`: the handler awaited nothing.",
  author: {
    type: "api",
    token: { id: "2c4e6a8b-0d1f-4b3c-9e5a-7f9b1d3e5a7c", name: "Release bot" },
  },
  attachments: [],
  edited_at: null,
  notified_at: null,
  created_at: "2026-11-04T10:02:11.000Z",
  updated_at: "2026-11-04T10:02:11.000Z",
};

/** Who made a change, as the feedback domain reads it. */
type ActorRead =
  | {
      kind: "user";
      id: string | null;
      name: string;
      clientName: string | null;
    }
  | { kind: "reviewer" | "api"; id: string | null; name: string }
  | { kind: "tracker"; tracker: z.infer<typeof TrackerActorSchema>["tracker"] }
  | { kind: "system" };

/** An Actor in the v2 conventions, shared by Comments and the Activity. */
export function serializeActor(actor: ActorRead): ApiV2Actor {
  switch (actor.kind) {
    case "user":
      return {
        type: "user",
        user: { id: actor.id, name: actor.name },
        client: toActorClient(actor.clientName),
      };
    case "reviewer":
      return { type: "reviewer", reviewer: { id: actor.id, name: actor.name } };
    case "api":
      return { type: "api", token: { id: actor.id, name: actor.name } };
    case "tracker":
      return { type: "tracker", tracker: actor.tracker };
    case "system":
      return { type: "system" };
  }
}

/** The `client` of a `user` Actor, from the name kept at writing. */
export function toActorClient(clientName: string | null | undefined) {
  return clientName ? { name: clientName } : null;
}

/** A Comment in the v2 conventions. */
export function serializeComment(comment: CommentRead): ApiV2Comment {
  return {
    id: comment.id,
    feedback_id: comment.feedbackId,
    visibility: comment.visibility,
    body: comment.body,
    author: serializeActor(comment.author),
    attachments: comment.attachments.map(serializeAttachment),
    edited_at: comment.editedAt?.toISOString() ?? null,
    notified_at: comment.notifiedAt?.toISOString() ?? null,
    created_at: comment.createdAt.toISOString(),
    updated_at: comment.updatedAt.toISOString(),
  };
}

const FeedbackIdParamSchema = z.string().openapi({
  param: { name: "id", in: "path" },
  description: "The id of the Feedback.",
  example: "11111111-1111-4111-8111-111111111111",
});

/** `{id}`: the Feedback whose conversation a Comment operation acts on. */
export const FeedbackPathSchema = z.object({ id: FeedbackIdParamSchema });

/** `{id}` and `{comment_id}`: one Comment under its Feedback. */
export const CommentPathSchema = z.object({
  id: FeedbackIdParamSchema,
  comment_id: z.string().openapi({
    param: { name: "comment_id", in: "path" },
    description: "The id of the Comment.",
    example: "6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f",
  }),
});
