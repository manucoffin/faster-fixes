import type { prisma } from "@workspace/db";
import type { Prisma } from "@workspace/db/types";

import { toAgentFeedbackItem } from "../_helpers/agent-feedback-serializer";
import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { refreshFeedbackRecording } from "./refresh-feedback-recording";

// One Feedback as a read hands it out, shared by the single read and the API
// v2 listing, so a listed Feedback and a read one never disagree.

export const feedbackReadInclude = {
  project: { select: { id: true, name: true } },
  reviewer: { select: { id: true, name: true } },
  video: { select: { title: true } },
  screenshot: { select: { key: true, provider: true, bucket: true } },
  recording: { select: { key: true } },
  transcript: { select: { state: true, language: true, sentences: true } },
} satisfies Prisma.FeedbackInclude;

type FeedbackReadRow = Prisma.FeedbackGetPayload<{
  include: typeof feedbackReadInclude;
}>;

export async function toFeedbackRead(
  feedback: FeedbackReadRow,
  db: typeof prisma,
  instanceTranscribes: boolean,
) {
  const [screenshotUrl, recording] = await Promise.all([
    feedback.screenshot ? getSignedAssetUrl(feedback.screenshot) : null,
    refreshFeedbackRecording(feedback, db, instanceTranscribes),
  ]);

  return {
    item: {
      ...toAgentFeedbackItem(feedback, screenshotUrl),
      recording,
    },
    // Not part of the v1 item, which publishes neither: API v2 summarises the
    // Project and the Reviewer and carries the last change.
    project: feedback.project,
    reviewer: feedback.reviewer,
    updatedAt: feedback.updatedAt,
    // Not part of the JSON item: the Markdown rendering names the Video.
    videoTitle: feedback.video?.title ?? null,
    // Not part of the JSON item either: the Markdown rendering tells an
    // instance that does not transcribe from a Recording with no transcript.
    instanceTranscribes,
    // Nor this: the Markdown rendering says the team removed the Recording.
    narratedRecordingRemoved:
      feedback.recordingForm === "narrated" && recording === null,
  };
}
