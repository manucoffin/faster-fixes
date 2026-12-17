import { toLegacyFeedbackStatus } from "@/app/_domains/feedback";
import { formatNarratedRecording } from "./format-narrated-recording";

type CreatedFeedbackRow = {
  id: string;
  status: string;
  description: string;
  pageUrl: string | null;
  clickX: number | null;
  clickY: number | null;
  selector: string | null;
  metadata: unknown;
  reviewer: { id: string; name: string };
  createdAt: Date;
  recordingForm: string | null;
  recordingDurationMs: number | null;
};

/**
 * The shape the widget API answers a narrated Recording upload with, the same
 * as an ordinary creation. Its Screenshot follows in its own request, so it has
 * no URL yet.
 */
export function formatCreatedFeedback<Row extends CreatedFeedbackRow>(
  feedback: Row,
) {
  return {
    id: feedback.id,
    status: toLegacyFeedbackStatus(feedback.status),
    comment: feedback.description,
    pageUrl: feedback.pageUrl,
    clickX: feedback.clickX,
    clickY: feedback.clickY,
    selector: feedback.selector,
    screenshotUrl: null,
    metadata: feedback.metadata,
    reviewer: feedback.reviewer,
    createdAt: feedback.createdAt,
    narratedRecording: formatNarratedRecording(feedback),
    // Created by the Reviewer of the token, so always theirs.
    own: true,
  };
}
