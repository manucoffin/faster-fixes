import { inngest } from "@/server/inngest";
import {
  buildEvent,
  feedbackCreatedEvent,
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
import { updateTranscript } from "./update-transcript";

/**
 * Prepares a narrated Recording's audio once it is stored: its segments are
 * joined into one file with its duration set, on every instance; then, where
 * the instance transcribes, that file is transcribed.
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
    ],
  },
  async ({ event, step }) => {
    const { feedbackId } = event.data;
    await step.run("join-audio", () =>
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

    const transcription = await step.run("transcribe", () => {
      const config = getTranscriptionConfig();
      return updateTranscript(feedbackId, {
        db: prisma,
        getAudio: (key) => getStorageObject({ key }),
        transcriber: config ? createTranscriber(config) : null,
      });
    });

    // A step of its own, so a failed send is retried without transcribing again.
    if (
      transcription.outcome === "ready" ||
      transcription.outcome === "empty"
    ) {
      await step.sendEvent(
        "send-transcript-settled",
        buildEvent(feedbackTranscriptSettledEvent, { feedbackId }),
      );
    }
    return transcription;
  },
);
