import { z } from "zod";

import { COMMENT_BODY_MAX_LENGTH } from "@/app/_domains/feedback";

import { hasApiTokenScope } from "../../../api-tokens/has-api-token-scope";
import { serializeComment } from "../../routes/comment-schema";
import {
  createCommentRoute,
  postComment,
} from "../../routes/create-comment-route";
import type { McpCaller } from "../authenticate-mcp-caller";
import { defineMcpTool } from "../define-mcp-tool";

// Two tools for one operation, so that a developer can approve notes
// automatically and confirm each Reply.

/** A `body` is required and not blank: a tool attaches no Attachment. */
const commentInput = {
  feedback_id: z
    .string()
    .min(1)
    .describe("The Feedback `id`, from `list_feedbacks`."),
  body: z
    .string()
    .max(COMMENT_BODY_MAX_LENGTH)
    .refine((body) => body.trim().length > 0, {
      message: "Write a body.",
      params: { code: "blank" },
    })
    .describe("Markdown, 10,000 characters at most. `@name` notifies no one."),
};

/** Writes the Comment as the caller and answers it as compact JSON. */
async function writeComment(
  caller: McpCaller,
  feedbackId: string,
  comment: {
    body: string;
    visibility: "internal" | "reviewer";
    notify: boolean;
  },
) {
  const created = await postComment(
    feedbackId,
    { ...comment, attachments: [] },
    caller,
  );
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(serializeComment(created)),
      },
    ],
  };
}

export const addInternalNoteTool = defineMcpTool({
  name: "add_internal_note",
  description: [
    "Adds an Internal note under a Feedback, read by the Organization alone: what you found, what you changed, what is left. The Reviewer never sees it, and the Status and Awaiting reply are unchanged.",
    "Answers the Comment as JSON, written by the API token, or by the Member who connected the client.",
  ].join(" "),
  operation: createCommentRoute,
  hints: {},
  input: z.object(commentInput).strict(),
  call: ({ feedback_id, body }, { caller }) =>
    writeComment(caller, feedback_id, {
      body,
      visibility: "internal",
      notify: true,
    }),
});

export const replyToReviewerTool = defineMcpTool({
  name: "reply_to_reviewer",
  description: [
    "Writes a Reply under a Feedback, read by its Reviewer, a person outside the Organization: ask one precise question when the Feedback is unclear, or say what was done. It ends Awaiting reply and never changes the Status.",
    "The Reply is emailed to the Reviewer a few minutes later when the Project sends those emails; `notify: false` keeps it silent.",
    "Answers the Comment as JSON, written by the API token, or by the Member who connected the client.",
  ].join(" "),
  operation: createCommentRoute,
  hints: { openWorld: true },
  // The one scope that lets a token write to someone outside the Organization.
  alsoRequires: (caller) => hasApiTokenScope(caller.scopes, "comments:reply"),
  input: z
    .object({
      ...commentInput,
      notify: z
        .boolean()
        .default(true)
        .describe(
          "`false` keeps the Reply from being emailed to the Reviewer, for a correction or an imported message. `true` by default.",
        ),
    })
    .strict(),
  call: ({ feedback_id, body, notify }, { caller }) =>
    writeComment(caller, feedback_id, { body, visibility: "reviewer", notify }),
});
