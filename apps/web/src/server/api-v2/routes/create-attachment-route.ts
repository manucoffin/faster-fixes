import type { z } from "@hono/zod-openapi";

import { createAttachment } from "@/app/_domains/feedback/_services/create-attachment";

import type { AuthenticatedApiToken } from "../../api-tokens/find-api-token";
import { createApiV2Route } from "../create-api-v2-route";
import { IdempotencyKeyHeaderSchema } from "../honour-idempotency-key";
import { ProblemError } from "../problem-error";
import { PlanLimitProblemSchema, ProblemSchema } from "../problem";
import {
  ATTACHMENT_EXAMPLE,
  AttachmentCreateSchema,
  AttachmentUploadSchema,
  serializeAttachment,
} from "./attachment-schema";

const problemContent = {
  "application/problem+json": { schema: ProblemSchema },
};

export const createAttachmentRoute = createApiV2Route({
  method: "post",
  path: "/attachments",
  operationId: "createAttachment",
  tags: ["Attachments"],
  summary: "Create an Attachment",
  description:
    "The first of the three steps of an upload. Declares a file and reserves an Attachment in the `uploading` state, with the URL that takes it: send the bytes with one `PUT` to `upload_url`, whose `Content-Type` and `Content-Length` are exactly the declared ones, within 15 minutes, then call `completeAttachment`. The type must be on the closed list, the extension one that type accepts, and the size 25,000,000 bytes at most. Uploading needs a write scope on Feedback or on Comments; a token holding only the legacy `feedbacks:create` cannot upload. An Attachment that is never attached is removed after 24 hours.",
  scopes: ["feedbacks:write", "comments:write"],
  request: {
    headers: IdempotencyKeyHeaderSchema,
    body: {
      required: true,
      content: {
        "application/json": {
          schema: AttachmentCreateSchema,
          example: {
            filename: "brief.pdf",
            content_type: "application/pdf",
            size: 182044,
          },
        },
      },
    },
  },
  responses: {
    201: {
      description:
        "The Attachment is reserved, `uploading`. A retry with the same `Idempotency-Key` and body gets this response back, marked `Idempotent-Replayed: true`.",
      headers: {
        Location: {
          description: "The URL of the created Attachment.",
          schema: {
            type: "string",
            example: "/api/v2/attachments/8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f",
          },
        },
        "Idempotent-Replayed": {
          description:
            "`true` on a response replayed for an `Idempotency-Key` already used with this request.",
          schema: { type: "string", enum: ["true"] },
        },
      },
      content: {
        "application/json": {
          schema: AttachmentUploadSchema,
          example: {
            ...ATTACHMENT_EXAMPLE,
            status: "uploading",
            url: null,
            url_expires_at: null,
            updated_at: ATTACHMENT_EXAMPLE.created_at,
            upload_url:
              "https://storage.example.com/uploads/attachments/9f2e/8b1d3f5a/file?X-Amz-Signature=…",
            upload_url_expires_at: "2026-12-15T10:15:00.000Z",
          },
        },
      },
    },
    400: {
      description:
        "The declaration is invalid, each faulty field named: a type outside the closed list, an extension the type does not accept, a file name with a path or over 255 characters, a size of zero or over 25,000,000 bytes, or an unknown field.",
      content: problemContent,
    },
    401: {
      description: "The token is missing, unknown, revoked or expired.",
      content: problemContent,
    },
    403: {
      description:
        'The token holds neither `feedbacks:write` nor `comments:write` (`insufficient_scope`), or the Organization\'s Attachment storage has no room for the declared size (`plan_limit_reached`, with `resource: "attachment_storage"`, and `limit` and `current` in bytes, `current` counting the uploads still in progress). Nothing is reserved, and nothing already stored is touched.',
      content: {
        "application/problem+json": { schema: PlanLimitProblemSchema },
      },
    },
    409: {
      description:
        "A request with the same `Idempotency-Key` is still running (`idempotency_request_in_progress`).",
      content: problemContent,
    },
    422: {
      description:
        "The `Idempotency-Key` was used in the last 24 hours with another request (`idempotency_key_reused`).",
      content: problemContent,
    },
  },
});

/** Reserves the declared file as the calling token's upload. */
export async function reserveAttachment(
  { filename, content_type, size }: z.infer<typeof AttachmentCreateSchema>,
  apiToken: AuthenticatedApiToken,
) {
  const result = await createAttachment({
    organizationId: apiToken.organizationId,
    filename,
    contentType: content_type,
    size,
    uploader: { kind: "api", apiTokenId: apiToken.id },
  });
  if (result.storageFull) {
    throw new ProblemError({
      status: 403,
      code: "plan_limit_reached",
      detail: `The Organization's Attachment storage has no room for this file: ${result.current} of its ${result.limit} bytes are taken. Delete Attachments or upgrade the Plan.`,
      extensions: {
        resource: "attachment_storage",
        limit: result.limit,
        current: result.current,
      },
    });
  }
  const { attachment, uploadUrl, uploadUrlExpiresAt } = result;
  return {
    ...serializeAttachment(attachment),
    upload_url: uploadUrl,
    upload_url_expires_at: uploadUrlExpiresAt.toISOString(),
  };
}

/** Where the created Attachment is read, for the `Location` header. */
export function attachmentLocation(attachmentId: string) {
  return `/api/v2/attachments/${attachmentId}`;
}
