import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackCreatedEvent,
  feedbackTranscriptRequestedEvent,
  feedbackTranscriptSettledEvent,
} from "@/server/inngest/events";
import { getStorageBucket, getStorageProvider } from "@/server/storage/config";
import {
  deleteStorageObjects,
  getStorageObject,
  putStorageObject,
} from "@/server/storage/objects";
import { getTranscriptionConfig } from "@/server/transcription/config";
import { createTranscriber } from "@/server/transcription/transcriber";
import { prisma } from "@workspace/db";
import { remuxAudioSegments } from "../_helpers/remux-audio-segments";
import { createJoinedAudio } from "./create-joined-audio";
import {
  TRANSCRIPTION_RETRY_DELAYS,
  updateTranscript,
  type UpdateTranscriptResult,
} from "./update-transcript";
import {
  updateTranscriptAfterUnreadableAudio,
  type UpdateTranscriptAfterUnreadableAudioResult,
} from "./update-transcript-after-unreadable-audio";

/**
 * Prepares a narrated Recording's audio once it is stored: its segments are
 * joined into one file with its duration set, on every instance; then, where
 * the instance transcribes, that file is transcribed, in up to five attempts
 * over about an hour. Unreadable audio makes the transcript unavailable. A
 * Member's manual try runs it again from the start.
 */
export const processNarratedRecording = inngest.createFunction(
  {
    id: "process-narrated-recording",
    retries: 4,
    // One run per Feedback at a time, and five per instance, so a burst of
    // Recordings does not flood storage or, later, the transcriber.
    concurrency: [{ key: "event.data.feedbackId", limit: 1 }, { limit: 5 }],
    triggers: [
      {
        event: feedbackCreatedEvent,
        if: "event.data.narratedRecording == true",
      },
      // A Member's manual try: the same run, the remux first when no joined
      // file exists.
      { event: feedbackTranscriptRequestedEvent },
    ],
  },
  async ({ event, step }) => {
    const { feedbackId } = event.data;
    const joined = await step.run("join-audio", () =>
      createJoinedAudio(feedbackId, {
        db: prisma,
        storage: {
          bucket: getStorageBucket(),
          provider: getStorageProvider(),
          get: (key) => getStorageObject({ key }),
          put: putStorageObject,
          deleteMany: deleteStorageObjects,
        },
        remux: remuxAudioSegments,
      }),
    );

    let transcription:
      | UpdateTranscriptResult
      | UpdateTranscriptAfterUnreadableAudioResult;
    if (joined.outcome === "unreadable") {
      transcription = await step.run("mark-transcript-unavailable", () =>
        updateTranscriptAfterUnreadableAudio(feedbackId, {
          db: prisma,
          transcribes: getTranscriptionConfig() !== null,
        }),
      );
    } else {
      // A retriable failure is not thrown: the job waits about 1, 5, 15 then
      // 40 minutes between attempts instead of the default backoff.
      for (let attempt = 1; ; attempt++) {
        const delay = TRANSCRIPTION_RETRY_DELAYS[attempt - 2];
        if (delay) await step.sleep(`wait-before-transcribe-${attempt}`, delay);
        transcription = await step.run(
          attempt === 1 ? "transcribe" : `transcribe-${attempt}`,
          () => {
            const config = getTranscriptionConfig();
            return updateTranscript(feedbackId, {
              db: prisma,
              getAudio: (key) => getStorageObject({ key }),
              transcriber: config ? createTranscriber(config) : null,
              attempt,
            });
          },
        );
        if (transcription.outcome !== "retry") break;
      }
    }

    // A step of its own, so a failed send is retried without transcribing again.
    if (
      transcription.outcome === "ready" ||
      transcription.outcome === "empty" ||
      transcription.outcome === "unavailable"
    ) {
      await step.sendEvent(
        "send-transcript-settled",
        buildEvent(feedbackTranscriptSettledEvent, { feedbackId }),
      );
    }
    return transcription;
  },
);
