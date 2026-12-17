/**
 * The widget API's HTTP boundary for an Attachment (ADR-0029): one multipart
 * request carries one file, under the `file` part, its type the part's own.
 * The answer is a `ready` Attachment of the Reviewer, which the creation of a
 * Feedback then names by its id.
 *
 * Checks run in this order: Project key (401), allowed origin (403), Reviewer
 * token (403), the `submit` rate limit (429), then the body: 413 past the cap,
 * 400 for a malformed form or no file, 400 for a file the closed list, the
 * 4 MB cap or its own content refuses, and 403 when Attachment storage is
 * full. That refusal names neither the Plan nor the Organization: a Reviewer
 * is not told about someone else's billing.
 */

import { WIDGET_ATTACHMENT_MAX_SIZE } from "@/app/_domains/feedback/_helpers/attachment-types";
import { createReceivedAttachment } from "@/app/_domains/feedback/_services/create-received-attachment";
import {
  isAllowedOrigin,
  readRequestOrigin,
} from "@/app/_domains/project/_helpers/is-allowed-origin";
import { findProjectByPublicId } from "@/app/_domains/project/_services/find-project-by-public-id";
import { findReviewerByToken } from "@/app/_domains/project/_services/find-reviewer-by-token";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { readFormDataWithin } from "../_helpers/read-form-data-within";
import {
  formatWidgetAttachment,
  WIDGET_ATTACHMENT_URL_EXPIRES_IN,
} from "../_helpers/format-widget-attachments";
import { widgetErrorResponse } from "../_helpers/widget-error-response";

// The file's cap and room for the multipart envelope, below the cloud host's
// 4.5 MB request body limit. The file itself is held to its cap after reading.
const UPLOAD_MAX_BYTES = WIDGET_ATTACHMENT_MAX_SIZE + 64 * 1024;

// POST /api/v1/feedback/attachments — upload one file
export async function POST(req: NextRequest) {
  const project = await findProjectByPublicId(req.headers.get("x-api-key"));
  if (!project) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isAllowedOrigin(readRequestOrigin(req.headers), project)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const reviewer = await findReviewerByToken(
    req.headers.get("x-reviewer-token"),
    project.id,
  );
  if (!reviewer) {
    return NextResponse.json(
      { error: "Invalid reviewer token" },
      { status: 403 },
    );
  }

  const { allowed } = await checkRateLimit(project.id, "submit");
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429 },
    );
  }

  const body = await readFormDataWithin(req, UPLOAD_MAX_BYTES);
  if (!body.ok) {
    return body.reason === "too-large"
      ? NextResponse.json(
          { error: "Files must be 4 MB or less." },
          { status: 413 },
        )
      : NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = body.formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  try {
    const created = await createReceivedAttachment({
      organizationId: project.organizationId,
      filename: file.name,
      contentType: file.type,
      body: Buffer.from(await file.arrayBuffer()),
      maxSize: WIDGET_ATTACHMENT_MAX_SIZE,
      uploader: { kind: "reviewer", reviewerId: reviewer.id },
      urlExpiresIn: WIDGET_ATTACHMENT_URL_EXPIRES_IN,
    });
    if (created.storageFull) {
      return NextResponse.json(
        { error: "This file cannot be stored." },
        { status: 403 },
      );
    }
    return NextResponse.json(formatWidgetAttachment(created.attachment), {
      status: 201,
    });
  } catch (error) {
    const response = widgetErrorResponse(error);
    if (response) return response;
    console.error("[feedback] attachment upload failed:", error);
    return NextResponse.json(
      { error: "Failed to store the file" },
      { status: 500 },
    );
  }
}
