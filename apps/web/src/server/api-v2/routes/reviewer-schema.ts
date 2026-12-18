import { z } from "@hono/zod-openapi";

import {
  ReviewerCreatedViaEnum,
  type ReviewerRead,
} from "@/app/_domains/project";

import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import type { ApiCallerReach } from "../api-caller";
import { ProjectSummarySchema } from "./feedback-schema";

export const REVIEWER_CREATED_VIA = ReviewerCreatedViaEnum.options;

export const ReviewerCreatedViaSchema = z
  .enum(REVIEWER_CREATED_VIA)
  .openapi("ReviewerCreatedVia", {
    description:
      "What brought the Reviewer: `member`, a Member in the dashboard; `api`, an API token; `open_origin`, a visit to an Open origin; `video`, a name claimed on a Video; `import`, the one Reviewer an import of Feedback attaches to.",
    example: "member",
  });

const VideoSummarySchema = z
  .object({
    id: z.string().openapi({ example: "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f" }),
    title: z.string().openapi({ example: "Launch teaser, cut 3" }),
  })
  .openapi("VideoSummary");

export const ReviewerSchema = z
  .object({
    id: z.string().openapi({ example: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e" }),
    project: ProjectSummarySchema,
    name: z.string().openapi({ example: "Dana Whitfield" }),
    email: z.string().nullable().openapi({
      description:
        "The address emails are sent to, in lower case; `null` when none was given. Set by a Member, by an API caller, or by the Reviewer on the Feedback page or the Share link page, in which case it appears only once the Reviewer confirmed it.",
      example: "dana@client.com",
    }),
    active: z.boolean().openapi({
      description:
        "Whether the Reviewer can give Feedback. A deactivated Reviewer keeps their Feedback and their link, which works again once they are restored.",
      example: true,
    }),
    receives_emails: z.boolean().openapi({
      description:
        "Whether an email can reach the Reviewer: active, with an address that did not use the Stop link. Becomes `true` when the Reviewer confirms an address they set themself.",
      example: true,
    }),
    created_via: ReviewerCreatedViaSchema,
    video: VideoSummarySchema.nullable().openapi({
      description:
        "The Video whose Share link brought the Reviewer, when `created_via` is `video`; otherwise `null`.",
    }),
    link: z.string().nullable().openapi({
      description:
        "The Reviewer link, a secret that gives Feedback as this Reviewer. `null` when the token lacks `reviewers:write`, for a `video` or an `import` Reviewer, and when the link cannot be rebuilt: issue a new one then.",
      example:
        "https://www.acme.com?ff_token=4f1c0b7e9a2d6c3e8b5a1f0d7c4e9b2a6d3f8c1e5b7a0d9c",
    }),
    invited_at: z.string().nullable().openapi({
      description:
        "When an Invite email was last requested, ISO 8601, UTC; `null` when none was.",
      example: "2026-11-02T16:45:10.000Z",
    }),
    created_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-10-20T09:00:00.000Z",
    }),
    updated_at: z.string().openapi({
      description: "ISO 8601, UTC.",
      example: "2026-11-02T16:45:10.000Z",
    }),
  })
  .openapi("Reviewer");

export type ApiV2Reviewer = z.infer<typeof ReviewerSchema>;

/** The Reviewer the reference shows, in a read and in a list. */
export const REVIEWER_EXAMPLE: ApiV2Reviewer = {
  id: "3e5a7c9b-1d2f-4a6b-8c0e-4f6a8b0c2d4e",
  project: {
    id: "9c1d4e6f-0b5e-4f7e-8c1a-2a3b4c5d6e7f",
    name: "Marketing site",
  },
  name: "Dana Whitfield",
  email: "dana@client.com",
  active: true,
  receives_emails: true,
  created_via: "api",
  video: null,
  link: "https://www.acme.com?ff_token=4f1c0b7e9a2d6c3e8b5a1f0d7c4e9b2a6d3f8c1e5b7a0d9c",
  invited_at: "2026-11-02T16:45:10.000Z",
  created_at: "2026-10-20T09:00:00.000Z",
  updated_at: "2026-11-02T16:45:10.000Z",
};

type SerializeReviewerOptions = {
  /** Only a token that may write Reviewers may act as one. */
  withLink: boolean;
};

/** A Reviewer in the v2 conventions, never with the bare Reviewer token. */
export function serializeReviewer(
  reviewer: ReviewerRead,
  { withLink }: SerializeReviewerOptions,
): ApiV2Reviewer {
  return {
    id: reviewer.id,
    project: reviewer.project,
    name: reviewer.name,
    email: reviewer.email,
    active: reviewer.isActive,
    receives_emails: reviewer.receivesEmails,
    created_via: reviewer.createdVia,
    video: reviewer.video,
    link: withLink ? reviewer.link : null,
    invited_at: reviewer.invitedAt?.toISOString() ?? null,
    created_at: reviewer.createdAt.toISOString(),
    updated_at: reviewer.updatedAt.toISOString(),
  };
}

/** The serializer for `caller`: the link only with `reviewers:write`. */
export function reviewerSerializerFor(caller: ApiCallerReach) {
  const options = {
    withLink: hasApiTokenScope(caller.scopes, "reviewers:write"),
  };
  return (reviewer: ReviewerRead) => serializeReviewer(reviewer, options);
}

export const ReviewerInviteSchema = z
  .object({
    sent: z.boolean().openapi({
      description: "Whether the Invite email was handed to the mailer.",
      example: false,
    }),
    reason: z.string().nullable().openapi({
      description:
        "Why it did not leave, `null` when it did: `invite_email_ceiling_reached` or `email_ceiling_reached`, the ceiling that stopped it. Any other reason an email could not leave refuses the request instead.",
      example: "email_ceiling_reached",
    }),
    resets_at: z.string().nullable().openapi({
      description:
        "When the ceiling that stopped it resets, ISO 8601, UTC; `null` when it left or when no time applies.",
      example: "2027-01-01T00:00:00.000Z",
    }),
  })
  .openapi("ReviewerInvite");

export const ReviewerWithInviteSchema = ReviewerSchema.extend({
  invite: ReviewerInviteSchema.nullable().openapi({
    description:
      "What happened to the Invite email the request asked for; `null` when none was asked. The action itself is done whatever it says.",
  }),
}).openapi("ReviewerWithInvite");

export type ApiV2ReviewerInvite = z.infer<typeof ReviewerInviteSchema>;

// What a Reviewer service says of an Invite email it was asked for: the shape
// both `requestReviewerInvite` and an invite sent with an action return.
type ReviewerInviteOutcome =
  | { sent: true }
  | { sent: false; reason: string; resetsAt: Date | null };

/** The Invite email outcome of a Reviewer service, in the v2 conventions. */
export function serializeReviewerInvite(
  invite: ReviewerInviteOutcome | null,
): ApiV2ReviewerInvite | null {
  if (!invite) return null;
  if (invite.sent) return { sent: true, reason: null, resets_at: null };
  return {
    sent: false,
    reason: invite.reason,
    resets_at: invite.resetsAt?.toISOString() ?? null,
  };
}
