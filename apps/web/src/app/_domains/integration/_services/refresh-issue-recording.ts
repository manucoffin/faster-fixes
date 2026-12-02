import { mergeRecordingTimeline } from "@/app/_domains/feedback";
import {
  type FeedbackWithRecording,
  refreshFeedbackRecordingSteps,
} from "@/server/recording/refresh-feedback-recording-steps";
import type { DiagnosticTrail } from "@fasterfixes/core";
import { prisma } from "@workspace/db";
import { buildFeedbackDashboardUrl } from "../_helpers/build-feedback-dashboard-url";
import {
  type IssueRecording,
  toIssueTimeline,
} from "../_helpers/github/format-issue-body";

/**
 * What an Issue says of a Feedback's Recording: its form, the player link,
 * the duration and the merged timeline, `null` when the file cannot be read.
 * Steps come from the cache when the derivation version matches and fill it
 * otherwise. `null` for a Feedback without a Recording or on a Video.
 *
 * Never reads the transcript: of the voice, only the first sentence leaves
 * Faster Fixes, as a title (ADR-0028).
 */
export async function refreshIssueRecording(
  feedback: FeedbackWithRecording & {
    videoId: string | null;
    diagnosticTrail: unknown;
  },
  db: typeof prisma = prisma,
): Promise<IssueRecording | null> {
  if (feedback.videoId !== null) return null;
  const recording = await refreshFeedbackRecordingSteps(feedback, db);
  if (!recording) return null;

  const form = feedback.recordingForm === "narrated" ? "narrated" : "automatic";
  const diagnosticTrail = feedback.diagnosticTrail as DiagnosticTrail | null;
  return {
    form,
    playerUrl: buildFeedbackDashboardUrl(feedback, { player: true }),
    durationMs: recording.durationMs,
    startedAt: recording.startedAt,
    timeline: recording.readable
      ? toIssueTimeline(
          form === "narrated"
            ? mergeRecordingTimeline({
                form,
                steps: recording.steps,
                diagnosticTrail,
                endedAt: recording.endedAt,
              })
            : mergeRecordingTimeline({
                steps: recording.steps,
                diagnosticTrail,
              }),
        )
      : null,
  };
}

export type RefreshIssueRecordingOutput = Awaited<
  ReturnType<typeof refreshIssueRecording>
>;
