import { z } from "@hono/zod-openapi";

import { getAttachment } from "@/app/_domains/feedback/_services/get-attachment";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { hasApiTokenScope } from "../../api-tokens/has-api-token-scope";
import { createApiV2Route } from "../create-api-v2-route";
import { ProblemSchema } from "../problem";
import {
  API_ATTACHMENT_URL_EXPIRES_IN,
  ATTACHMENT_EXAMPLE,
  AttachmentPathSchema,
  AttachmentSchema,
  serializeAttachment,
} from "./attachment-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const getAttachmentRoute = createApiV2Route({
  method: "get",
  path: "/attachments/{id}",
  operationId: "getAttachment",
  tags: ["Attachments"],
  summary: "Read an Attachment",
  description:
    "Returns one Attachment with a fresh signed `url`, which works for 5 minutes: read it again when the one you hold expired. An Attachment has no visibility of its own and follows its parent: one of a Comment needs `comments:read`, one of a Feedback `feedbacks:read`, and the Feedback must be in a Project the token covers. An Attachment not attached yet is returned to the token that uploaded it and to no other. Every other case answers `404`.",
  scopes: [
    "feedbacks:read",
    "comments:read",
    "feedbacks:write",
    "comments:write",
  ],
  request: {
    params: AttachmentPathSchema,
    query: z.object({}).strict(),
  },
  responses: {
    200: {
      description: "The Attachment.",
      content: {
        "application/json": {
          schema: AttachmentSchema,
          example: {
            ...ATTACHMENT_EXAMPLE,
            feedback_id: "11111111-1111-4111-8111-111111111111",
            comment_id: "6d8f0b2c-4e6a-4c8e-9a1c-3e5f7a9b1d2f",
          },
        },
      },
    },
    400: {
      description: "A query parameter is unknown.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token holds none of `feedbacks:read`, `comments:read`, `feedbacks:write` and `comments:write` (`insufficient_scope`).",
      content: problemContent,
    },
    404: {
      description:
        "No Attachment with this id that the token may read: its parent is outside the Projects it covers or needs a read scope it does not hold, or it is not attached and another caller uploaded it.",
      content: problemContent,
    },
  },
});

/** The Attachment `attachmentId` as the token may read it, with a fresh URL. */
export async function readAttachment(
  attachmentId: string,
  apiToken: AuthenticatedApiToken,
) {
  const attachment = await getAttachment({
    attachmentId,
    organizationId: apiToken.organizationId,
    projectIds: apiToken.projects.map((project) => project.id),
    reads: {
      feedbacks: hasApiTokenScope(apiToken.scopes, "feedbacks:read"),
      comments: hasApiTokenScope(apiToken.scopes, "comments:read"),
    },
    uploader: { kind: "api", apiTokenId: apiToken.id },
    urlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
  });
  return serializeAttachment(attachment);
}
