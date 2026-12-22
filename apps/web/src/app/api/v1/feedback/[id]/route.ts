/**
 * The widget API's HTTP boundary for one Feedback: Project resolution, the
 * Allowed origins match, the Reviewer token, the rate limit, the body parse and
 * the `DomainError` mapping live here, so the `_services/` functions below stay
 * transport-agnostic.
 */

import { ATTACHMENTS_PER_PARENT } from "@/app/_domains/feedback";
import { requireWidgetReviewer } from "@/app/_domains/project/_services/widget-access";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  widgetAccessRefusedResponse,
  widgetErrorResponse,
} from "../_helpers/widget-error-response";
import { deleteFeedback } from "../_services/delete-feedback";
import { getReviewerFeedback } from "../_services/get-reviewer-feedback";
import { updateFeedback } from "../_services/update-feedback";

type RouteParams = { params: Promise<{ id: string }> };

// A narrated Recording is the subject of its Feedback, so its note may be
// cleared; every other Feedback keeps refusing an empty comment. Attachments
// can only be removed here: nothing is added to a submitted Feedback.
function updateFeedbackSchema({
  recordingForm,
}: {
  recordingForm: string | null;
}) {
  const comment = z.string().trim();
  return z.object({
    comment: recordingForm === "narrated" ? comment : comment.min(1),
    removeAttachments: z
      .array(z.string().min(1))
      .max(ATTACHMENTS_PER_PARENT)
      .optional(),
  });
}

// PUT /api/v1/feedback/:id — edit feedback comment, remove its Attachments
export async function PUT(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  const access = await requireWidgetReviewer(req.headers, "submit");
  if (!access.ok) return widgetAccessRefusedResponse(access.refusal);
  const { project, reviewer } = access;

  try {
    // Existence and ownership come before the body is read: an unknown
    // Feedback with a broken payload answers 404, not 400.
    const feedback = await getReviewerFeedback({
      feedbackId: id,
      projectId: project.id,
      reviewerId: reviewer.id,
      sharedReview: project.sharedReview,
    });

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = updateFeedbackSchema(feedback).safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: z.flattenError(parsed.error) },
        { status: 422 },
      );
    }

    const updated = await updateFeedback({
      feedbackId: id,
      description: parsed.data.comment,
      removeAttachmentIds: parsed.data.removeAttachments,
      actor: { kind: "reviewer", reviewerId: reviewer.id },
      actorName: reviewer.name,
    });

    return NextResponse.json(updated);
  } catch (error) {
    const response = widgetErrorResponse(error);
    if (!response) throw error;
    return response;
  }
}

// DELETE /api/v1/feedback/:id — delete feedback
export async function DELETE(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;

  const access = await requireWidgetReviewer(req.headers, "submit");
  if (!access.ok) return widgetAccessRefusedResponse(access.refusal);
  const { project, reviewer } = access;

  try {
    await getReviewerFeedback({
      feedbackId: id,
      projectId: project.id,
      reviewerId: reviewer.id,
      sharedReview: project.sharedReview,
    });
    await deleteFeedback({ feedbackId: id });

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    const response = widgetErrorResponse(error);
    if (!response) throw error;
    return response;
  }
}
