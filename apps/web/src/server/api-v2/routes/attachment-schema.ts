import { z } from "@hono/zod-openapi";

import {
  ATTACHMENT_CONTENT_TYPES,
  ATTACHMENT_FILENAME_MAX_LENGTH,
  ATTACHMENT_MAX_SIZE,
  type AttachmentRead,
  attachmentFileErrors,
} from "@/app/_domains/feedback";

const ISO_TIMESTAMP_DESCRIPTION = "ISO 8601, UTC.";

/** A signed read leaving through the API lasts 5 minutes. */
export const API_ATTACHMENT_URL_EXPIRES_IN = 300;

export const AttachmentContentTypeSchema = z
  .enum(ATTACHMENT_CONTENT_TYPES)
  .openapi("AttachmentContentType", {
    description:
      "The closed list of types an Attachment may have: PNG, JPEG, WebP and GIF images, PDF, plain text, CSV, JSON, and DOCX, XLSX and PPTX documents. Everything else is refused, SVG, HTML, ZIP, executables, macro-enabled Office formats and video included.",
    example: "application/pdf",
  });

export const AttachmentSchema = z
  .object({
    id: z.string().openapi({ example: "8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f" }),
    filename: z.string().openapi({
      description: "The file name, as declared.",
      example: "brief.pdf",
    }),
    content_type: AttachmentContentTypeSchema,
    size: z.number().int().openapi({
      description: "In bytes, as declared.",
      example: 182044,
    }),
    status: z.enum(["uploading", "ready"]).openapi({
      description:
        "`uploading` from creation until the upload is completed, then `ready`.",
      example: "ready",
    }),
    feedback_id: z.string().nullable().openapi({
      description:
        "The Feedback it hangs under, directly or through its Comment. `null` until it is attached.",
      example: null,
    }),
    comment_id: z.string().nullable().openapi({
      description:
        "The Comment it belongs to; `null` for an Attachment of the Feedback itself, and until it is attached.",
      example: null,
    }),
    url: z.string().nullable().openapi({
      description:
        "A signed URL that downloads the file under its name, with the type recorded at upload. It works for 5 minutes: read the Attachment again with `getAttachment` for a fresh one. `null` while `uploading`.",
      example:
        "https://storage.example.com/uploads/attachments/9f2e/8b1d3f5a/file?X-Amz-Signature=…",
    }),
    url_expires_at: z
      .string()
      .nullable()
      .openapi({
        description: `When \`url\` stops working, 5 minutes after the read. ${ISO_TIMESTAMP_DESCRIPTION} \`null\` with it.`,
        example: "2026-12-15T10:05:00.000Z",
      }),
    created_at: z.string().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
      example: "2026-12-15T10:00:00.000Z",
    }),
    updated_at: z.string().openapi({
      description: ISO_TIMESTAMP_DESCRIPTION,
      example: "2026-12-15T10:00:04.000Z",
    }),
  })
  .openapi("Attachment");

type ApiV2Attachment = z.infer<typeof AttachmentSchema>;

export const AttachmentUploadSchema = AttachmentSchema.extend({
  upload_url: z.string().openapi({
    description:
      "Send the file here with one `PUT` whose `Content-Type` and `Content-Length` are exactly the declared ones. Any other request is refused by the storage.",
    example:
      "https://storage.example.com/uploads/attachments/9f2e/8b1d3f5a/file?X-Amz-Signature=…",
  }),
  upload_url_expires_at: z.string().openapi({
    description: `When \`upload_url\` stops working, 15 minutes after creation. ${ISO_TIMESTAMP_DESCRIPTION}`,
    example: "2026-12-15T10:15:00.000Z",
  }),
}).openapi("AttachmentUpload");

/** The Attachment the reference shows, once its upload is completed. */
export const ATTACHMENT_EXAMPLE: ApiV2Attachment = {
  id: "8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f",
  filename: "brief.pdf",
  content_type: "application/pdf",
  size: 182044,
  status: "ready",
  feedback_id: null,
  comment_id: null,
  url: "https://storage.example.com/uploads/attachments/9f2e/8b1d3f5a/file?X-Amz-Signature=…",
  url_expires_at: "2026-12-15T10:05:00.000Z",
  created_at: "2026-12-15T10:00:00.000Z",
  updated_at: "2026-12-15T10:00:04.000Z",
};

/** An Attachment in the v2 conventions, its `url` as the read signed it. */
export function serializeAttachment(
  attachment: AttachmentRead,
): ApiV2Attachment {
  return {
    id: attachment.id,
    filename: attachment.filename,
    content_type: attachment.contentType as ApiV2Attachment["content_type"],
    size: attachment.size,
    status: attachment.state,
    feedback_id: attachment.feedbackId,
    comment_id: attachment.commentId,
    url: attachment.url,
    url_expires_at: attachment.urlExpiresAt?.toISOString() ?? null,
    created_at: attachment.createdAt.toISOString(),
    updated_at: attachment.updatedAt.toISOString(),
  };
}

/** `{id}`: one Attachment. */
export const AttachmentPathSchema = z.object({
  id: z.string().openapi({
    param: { name: "id", in: "path" },
    description: "The id of the Attachment.",
    example: "8b1d3f5a-7c9e-4b2d-8f4a-6c8e0a2b4d6f",
  }),
});

/** The declaration of a file, checked against the closed list and the caps. */
export const AttachmentCreateSchema = z
  .object({
    filename: z
      .string()
      .min(1)
      .max(ATTACHMENT_FILENAME_MAX_LENGTH)
      .openapi({
        description: `The file name, without a path, ${ATTACHMENT_FILENAME_MAX_LENGTH} characters at most. Its extension must be one the type accepts.`,
        example: "brief.pdf",
      }),
    content_type: AttachmentContentTypeSchema,
    size: z
      .number()
      .int()
      .min(1)
      .max(ATTACHMENT_MAX_SIZE)
      .openapi({
        description: `The exact size of the file, in bytes: 1 to ${ATTACHMENT_MAX_SIZE.toLocaleString("en-US")} (25 MB).`,
        example: 182044,
      }),
  })
  .strict()
  .superRefine(({ filename, content_type, size }, ctx) => {
    // The shapes are checked above; what is left is the name against its type.
    const nameErrors = attachmentFileErrors({
      filename,
      contentType: content_type,
      size,
    }).filter(
      (error) =>
        error.code === "extension_mismatch" ||
        error.code === "invalid_filename",
    );
    for (const error of nameErrors) {
      ctx.addIssue({
        code: "custom",
        path: [error.field],
        message: error.detail,
        params: { code: error.code },
      });
    }
  })
  .openapi("AttachmentCreate");
