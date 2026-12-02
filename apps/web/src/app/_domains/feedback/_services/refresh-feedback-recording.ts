import { getSignedAssetUrl } from "@/server/storage/get-signed-asset-url";
import { isTranscriptionEnabled } from "@/server/transcription/config";
import { prisma } from "@workspace/db";
import {
  type FeedbackWithRecording,
  refreshFeedbackRecordingSteps,
} from "@/server/recording/refresh-feedback-recording-steps";
import { readAgentTranscript } from "../_helpers/read-agent-transcript";

type FeedbackWithRecordingAndTranscript = FeedbackWithRecording & {
  transcript: {
    state: string;
    language: string | null;
    sentences: unknown;
  } | null;
};

/**
 * A Feedback's Recording as the agent surface hands it out: its form, its
 * steps, from the cache when the derivation version matches, otherwise read
 * from the file and cached, the transcript of a narrated one, plus a signed
 * link to the events file, never to the voice (ADR-0028). `null` when no
 * Recording has reached the server.
 */
export async function refreshFeedbackRecording(
  feedback: FeedbackWithRecordingAndTranscript,
  db: typeof prisma = prisma,
  transcribes: boolean = isTranscriptionEnabled(),
) {
  const recording = await refreshFeedbackRecordingSteps(feedback, db);
  if (!recording || !feedback.recording) return null;
  const form =
    feedback.recordingForm === "narrated"
      ? ("narrated" as const)
      : ("automatic" as const);
  return {
    ...recording,
    url: await getSignedAssetUrl(feedback.recording),
    form,
    transcript:
      form === "narrated" && transcribes
        ? readAgentTranscript(feedback.transcript)
        : null,
  };
}

export type RefreshFeedbackRecordingOutput = Awaited<
  ReturnType<typeof refreshFeedbackRecording>
>;
