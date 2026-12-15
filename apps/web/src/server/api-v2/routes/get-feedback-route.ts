import { z } from "@hono/zod-openapi";

import {
  formatConversationMarkdown,
  type GetFeedbackOutput,
} from "@/app/_domains/feedback";
import { getFeedback } from "@/app/_domains/feedback/_services/get-feedback";
import { listComments } from "@/app/_domains/feedback/_services/list-comments";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { createApiV2Route } from "../create-api-v2-route";
import { API_ATTACHMENT_URL_EXPIRES_IN } from "./attachment-schema";
import { ProblemSchema } from "../problem";
import { FEEDBACK_EXAMPLE } from "./feedback-example";
import {
  FeedbackFormatQuerySchema,
  FeedbackMarkdownSchema,
  formatFeedbackMarkdown,
} from "./feedback-markdown";
import { FeedbackSchema } from "./feedback-schema";

/** The most Comments the Markdown of one Feedback carries. */
const CONVERSATION_MARKDOWN_LIMIT = 200;

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getFeedbackRoute = createApiV2Route({
  method: "get",
  path: "/feedbacks/{id}",
  operationId: "getFeedback",
  tags: ["Feedback"],
  summary: "Read a Feedback",
  description:
    "Returns one Feedback with everything needed to act on it: the Reviewer's description, where it was given, the page context, the diagnostic trail, the Recording with its steps and whether the Reviewer awaits a reply. With `format=markdown`, a token holding `comments:read` also receives the conversation, Internal notes and Replies labelled. A Feedback of a Project the token does not cover answers `404`.",
  scopes: ["feedbacks:read"],
  request: {
    params: z.object({
      id: z.string().openapi({
        param: { name: "id", in: "path" },
        description: "The id of the Feedback.",
        example: "11111111-1111-4111-8111-111111111111",
      }),
    }),
    query: z.object({ format: FeedbackFormatQuerySchema }).strict(),
  },
  responses: {
    200: {
      description: "The Feedback.",
      content: {
        "application/json": {
          schema: FeedbackSchema,
          example: FEEDBACK_EXAMPLE,
        },
        "text/markdown": {
          schema: FeedbackMarkdownSchema,
          example:
            "## Feedback 11111111-1111-4111-8111-111111111111\n\n> The save button does nothing.",
        },
      },
    },
    400: {
      description: "A query parameter is unknown or invalid.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description: "The token does not hold `feedbacks:read`.",
      content: problemContent,
    },
    404: {
      description: "No Feedback with this id in a Project the token covers.",
      content: problemContent,
    },
  },
});

/** The Feedback `id`, among the covered Projects only. */
export function readFeedback(id: string, apiToken: AuthenticatedApiToken) {
  return getFeedback({
    feedbackId: id,
    projectIds: apiToken.projects.map((project) => project.id),
    attachmentUrlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
  });
}

/**
 * One Feedback as Markdown with its conversation, both visibilities labelled,
 * when the token may read Comments; without it otherwise.
 */
export async function readFeedbackMarkdown(
  feedback: GetFeedbackOutput,
  apiToken: AuthenticatedApiToken,
) {
  const markdown = formatFeedbackMarkdown(feedback);
  if (!hasApiTokenScope(apiToken.scopes, "comments:read")) return markdown;

  const { items, next } = await listComments({
    feedbackId: feedback.item.id,
    projectIds: apiToken.projects.map(({ id }) => id),
    organizationId: apiToken.organizationId,
    attachmentUrlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
    sort: { field: "createdAt", direction: "asc" },
    after: null,
    limit: CONVERSATION_MARKDOWN_LIMIT,
  });
  return `${markdown}\n\n${formatConversationMarkdown(items, { hasMore: next !== null })}`;
}
