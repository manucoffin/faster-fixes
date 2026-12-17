/**
 * The widget API's HTTP boundary for the Replies of one Feedback: Project
 * resolution, the Allowed origins match, the Reviewer token, the rate limit,
 * the Feedback's own Reviewer, the body parse and the `DomainError` mapping
 * live here. Not part of the public API and not in the OpenAPI document.
 */

import {
  ATTACHMENTS_PER_PARENT,
  COMMENT_BODY_MAX_LENGTH,
} from "@/app/_domains/feedback";
import { createReviewerReply } from "@/app/_domains/feedback/_services/create-reviewer-reply";
import {
  isAllowedOrigin,
  readRequestOrigin,
} from "@/app/_domains/project/_helpers/is-allowed-origin";
import { findProjectByPublicId } from "@/app/_domains/project/_services/find-project-by-public-id";
import { findReviewerByToken } from "@/app/_domains/project/_services/find-reviewer-by-token";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { widgetErrorResponse } from "../../_helpers/widget-error-response";
import { getReviewerFeedback } from "../../_services/get-reviewer-feedback";
import { listWidgetReplies } from "../../_services/list-widget-replies";

type RouteParams = { params: Promise<{ id: string }> };

const createReplySchema = z
  .object({
    body: z.string().max(COMMENT_BODY_MAX_LENGTH).default(""),
    attachments: z
      .array(z.string().min(1))
      .max(ATTACHMENTS_PER_PARENT)
      .default([]),
  })
  .refine(
    ({ body, attachments }) => body.trim().length > 0 || attachments.length > 0,
    { message: "Write a reply or attach a file.", path: ["body"] },
  );

/**
 * The checks every Widget route runs, in their order, then the Feedback's own
 * Reviewer. Answers the refusal, or the Project and the Reviewer.
 */
async function authorizeReplies(
  req: NextRequest,
  feedbackId: string,
  counter: "read" | "submit",
) {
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

  const { allowed } = await checkRateLimit(project.id, counter);
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429 },
    );
  }

  await getReviewerFeedback({
    feedbackId,
    projectId: project.id,
    reviewerId: reviewer.id,
    sharedReview: project.sharedReview,
  });

  return { project, reviewer };
}

// GET /api/v1/feedback/:id/replies — the Replies of the Reviewer's own Feedback
export async function GET(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  try {
    const authorized = await authorizeReplies(req, id, "read");
    if (authorized instanceof NextResponse) return authorized;

    const replies = await listWidgetReplies({
      feedbackId: id,
      organizationId: authorized.project.organizationId,
    });

    return NextResponse.json({ replies });
  } catch (error) {
    const response = widgetErrorResponse(error);
    if (!response) throw error;
    return response;
  }
}

// POST /api/v1/feedback/:id/replies — post a Reply under it
export async function POST(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  try {
    // Existence and ownership come before the body is read: an unknown
    // Feedback with a broken payload answers 404, not 400.
    const authorized = await authorizeReplies(req, id, "submit");
    if (authorized instanceof NextResponse) return authorized;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = createReplySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: z.flattenError(parsed.error) },
        { status: 422 },
      );
    }

    const created = await createReviewerReply({
      feedbackId: id,
      body: parsed.data.body,
      attachmentIds: parsed.data.attachments,
      actor: { kind: "reviewer", reviewerId: authorized.reviewer.id },
    });

    const [reply] = await listWidgetReplies({
      feedbackId: id,
      organizationId: authorized.project.organizationId,
      commentId: created.id,
    });

    return NextResponse.json(reply, { status: 201 });
  } catch (error) {
    const response = widgetErrorResponse(error);
    if (!response) throw error;
    return response;
  }
}
