import { completeAttachment } from "@/app/_domains/feedback/_services/complete-attachment";
import { BadRequestError, ConflictError } from "@/server/errors/domain-errors";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { ProblemSchema } from "../problem";
import { ProblemError } from "../problem-error";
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

export const completeAttachmentRoute = createApiV2Route({
  method: "post",
  path: "/attachments/{id}/complete",
  operationId: "completeAttachment",
  tags: ["Attachments"],
  summary: "Complete an Attachment",
  description:
    "The last of the three steps of an upload, once the bytes were sent to `upload_url`. The first bytes of the file are compared with the declared type: the signature of an image or a PDF, the ZIP container of an Office document, UTF-8 text with no NUL for a text type. A match makes the Attachment `ready`, to be attached by the token that uploaded it. A mismatch deletes the file and the Attachment. Called again on a `ready` Attachment, it answers the same. Only the token that created the Attachment completes it.",
  scopes: ["feedbacks:write", "comments:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    params: AttachmentPathSchema,
  },
  responses: {
    200: {
      description: "The Attachment, now `ready`.",
      content: {
        "application/json": {
          schema: AttachmentSchema,
          example: ATTACHMENT_EXAMPLE,
        },
      },
    },
    400: {
      description:
        "The content of the file does not match its declared type (`attachment_type_mismatch`). The file and the Attachment are deleted, and the id answers `404` from then on.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        "The token holds neither `feedbacks:write` nor `comments:write` (`insufficient_scope`).",
      content: problemContent,
    },
    404: {
      description: "No Attachment with this id created by this token.",
      content: problemContent,
    },
    409: {
      description:
        "No file was sent to the upload URL yet (`attachment_not_uploaded`), or a request with the same `Idempotency-Key` is still running (`idempotency_request_in_progress`).",
      content: problemContent,
    },
    422: {
      description:
        "The `Idempotency-Key` was used in the last 24 hours with another request (`idempotency_key_reused`).",
      content: problemContent,
    },
  },
});

/** Completes the calling token's upload `attachmentId`. */
export async function finishAttachment(
  attachmentId: string,
  apiToken: AuthenticatedApiToken,
) {
  try {
    const attachment = await completeAttachment({
      attachmentId,
      uploader: { kind: "api", apiTokenId: apiToken.id },
      urlExpiresIn: API_ATTACHMENT_URL_EXPIRES_IN,
    });
    return serializeAttachment(attachment);
  } catch (error) {
    if (error instanceof ConflictError) {
      throw new ProblemError({
        status: 409,
        code: "attachment_not_uploaded",
        detail: error.message,
      });
    }
    if (error instanceof BadRequestError) {
      throw new ProblemError({
        status: 400,
        code: "attachment_type_mismatch",
        detail: error.message,
      });
    }
    throw error;
  }
}
