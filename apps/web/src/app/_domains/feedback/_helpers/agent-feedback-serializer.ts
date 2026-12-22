import type { CustomMetadata, DiagnosticTrail } from "@fasterfixes/core";
import { readTitleFirstSentence } from "./get-feedback-title";
import { summarizeFeedbackRecording } from "./read-cached-recording-steps";
import { readFeedbackSelection } from "./read-feedback-selection";

/**
 * The JSON shape of a Feedback for an agent: one serializer for the agent API
 * listing and the dashboard export, so both surfaces hand out the same keys.
 */

type FeedbackRow = {
  id: string;
  status: string;
  description: string;
  videoId: string | null;
  pageUrl: string | null;
  startMs: number | null;
  endMs: number | null;
  frameX: number | null;
  frameY: number | null;
  frameWidth: number | null;
  frameHeight: number | null;
  selector: string | null;
  clickX: number | null;
  clickY: number | null;
  viewportWidth: number | null;
  viewportHeight: number | null;
  browserName: string | null;
  browserVersion: string | null;
  os: string | null;
  metadata: unknown;
  diagnosticTrail: unknown;
  customMetadata: unknown;
  reviewer: { name: string };
  createdAt: Date;
};

type VideoRow = {
  id: string;
  title: string;
  filename: string;
  durationMs: number | null;
  width: number | null;
  height: number | null;
};

export function toAgentFeedbackItem(
  f: FeedbackRow,
  screenshotUrl: string | null,
) {
  const isVideoFeedback = f.videoId !== null;

  return {
    id: f.id,
    status: f.status,
    // The note as written: never the fallback label, never a spoken sentence.
    description: f.description,
    videoId: f.videoId,
    pageUrl: f.pageUrl,
    selection: readFeedbackSelection(f),
    selector: f.selector,
    clickX: f.clickX,
    clickY: f.clickY,
    viewportWidth: f.viewportWidth,
    viewportHeight: f.viewportHeight,
    browserName: f.browserName,
    browserVersion: f.browserVersion,
    os: f.os,
    screenshotUrl,
    // The Widget's page context has no counterpart on a video Feedback.
    metadata: isVideoFeedback
      ? null
      : (f.metadata as Record<string, unknown> | null),
    diagnosticTrail: isVideoFeedback
      ? null
      : (f.diagnosticTrail as DiagnosticTrail | null),
    customMetadata: isVideoFeedback
      ? null
      : (f.customMetadata as CustomMetadata | null),
    reviewerName: f.reviewer.name,
    createdAt: f.createdAt,
  };
}

type FeedbackListRow = FeedbackRow &
  Parameters<typeof summarizeFeedbackRecording>[0] & {
    recordingForm: string | null;
    transcript: { state: string; firstSentence: string } | null;
  };

/**
 * One Feedback of a listing: the item of {@link toAgentFeedbackItem} with a
 * summary of its Recording. The agent API listing and the Webhook event payload
 * both compose it here, so the two cannot drift.
 */
export function toAgentFeedbackListItem(
  f: FeedbackListRow,
  screenshotUrl: string | null,
) {
  const item = toAgentFeedbackItem(f, screenshotUrl);
  const narrated = f.recordingForm === "narrated";
  const summary = summarizeFeedbackRecording(f);
  return {
    ...item,
    // A narrated Trail can weigh 256 KB: a listing leaves it to
    // get_feedback, also once the Recording was removed.
    diagnosticTrail: narrated ? null : item.diagnosticTrail,
    recording: summary
      ? {
          ...summary,
          form: narrated ? ("narrated" as const) : ("automatic" as const),
          // The stored first sentence only, never the sentences (ADR-0028).
          firstSentence: narrated ? readTitleFirstSentence(f.transcript) : null,
        }
      : null,
  };
}

/** What an agent needs to turn normalized coordinates into pixels. */
export function toAgentVideoBlock(video: VideoRow) {
  return {
    id: video.id,
    title: video.title,
    filename: video.filename,
    durationMs: video.durationMs,
    width: video.width,
    height: video.height,
  };
}
