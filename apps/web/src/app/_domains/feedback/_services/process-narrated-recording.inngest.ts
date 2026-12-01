import { inngest } from "@/server/inngest";
import { feedbackCreatedEvent } from "@/server/inngest/events";
import { getStorageBucket, getStorageProvider } from "@/server/storage/config";
import {
  deleteStorageObjects,
  getStorageObject,
  putStorageObject,
} from "@/server/storage/objects";
import { prisma } from "@workspace/db";
import { remuxAudioSegments } from "../_helpers/remux-audio-segments";
import { createJoinedAudio } from "./create-joined-audio";

/**
 * Prepares a narrated Recording's audio once it is stored: its segments are
 * joined into one file with its duration set, on every instance.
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
  async ({ event, step }) =>
    step.run("join-audio", () =>
      createJoinedAudio(event.data.feedbackId, {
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
    ),
);
