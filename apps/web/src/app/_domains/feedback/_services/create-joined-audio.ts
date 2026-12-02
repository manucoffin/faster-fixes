import { NotFoundError } from "@/server/errors/domain-errors";
import type { prisma } from "@workspace/db";
import crypto from "crypto";
import {
  type AudioSegmentFile,
  type RemuxedAudio,
  UnreadableAudioError,
} from "../_helpers/remux-audio-segments";

/** The storage the instance already uses, in the bucket it writes to. */
export type JoinedAudioStorage = {
  bucket: string;
  provider: string;
  /** The stored bytes, `null` when the object is absent. */
  get(key: string): Promise<Buffer | null>;
  put(object: {
    key: string;
    body: Buffer<ArrayBuffer>;
    contentType: string;
  }): Promise<void>;
  deleteMany(keys: string[]): Promise<{ errors: { key: string }[] }>;
};

export type CreateJoinedAudioDeps = {
  db: typeof prisma;
  storage: JoinedAudioStorage;
  remux: (segments: AudioSegmentFile[]) => Promise<RemuxedAudio>;
};

export type CreateJoinedAudioResult =
  | { outcome: "joined"; joinedAudioId: string }
  | { outcome: "already-joined" }
  /** The Feedback is gone, or its narrated Recording was removed. */
  | { outcome: "no-narrated-recording" }
  /** Final: the segments stay and nothing is linked. */
  | { outcome: "unreadable" };

// Thrown inside the transaction to roll back the Asset when the Feedback
// changed under the run.
class FeedbackChangedError extends Error {}

function getJoinedAudioExtension(contentType: string) {
  return contentType.startsWith("audio/mp4") ? "m4a" : "webm";
}

function findNarratedFeedback(db: typeof prisma, feedbackId: string) {
  return db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      projectId: true,
      recordingId: true,
      recordingForm: true,
      joinedAudioId: true,
      audioSegments: {
        orderBy: { position: "asc" },
        select: { startedAt: true, asset: { select: { id: true, key: true } } },
      },
    },
  });
}

async function readSegmentFiles(
  storage: JoinedAudioStorage,
  segments: { startedAt: Date; asset: { key: string } }[],
) {
  return Promise.all(
    segments.map(async (segment): Promise<AudioSegmentFile> => {
      const bytes = await storage.get(segment.asset.key);
      // Retried by the job: a run that finds the Feedback gone ends cleanly.
      if (!bytes) {
        throw new NotFoundError("Audio segment missing from storage.");
      }
      return { bytes, startedAt: segment.startedAt.getTime() };
    }),
  );
}

/**
 * Joins a narrated Recording's audio segments into one file, stores it in the
 * Project's audio folder with an Asset, links it to the Feedback and deletes
 * the segments. The writes are ordered so a crash leaves either the segments
 * or a file with no row, never a Feedback with no audio. Safe to repeat: a run
 * that finds the joined file linked stores nothing. A storage error is thrown
 * for the job to retry; a file the remux cannot read is final.
 */
export async function createJoinedAudio(
  feedbackId: string,
  { db, storage, remux }: CreateJoinedAudioDeps,
): Promise<CreateJoinedAudioResult> {
  const feedback = await findNarratedFeedback(db, feedbackId);
  // A removed Recording keeps its form and clears `recordingId`.
  if (
    !feedback ||
    feedback.recordingForm !== "narrated" ||
    !feedback.recordingId
  ) {
    return { outcome: "no-narrated-recording" };
  }
  if (feedback.joinedAudioId) return { outcome: "already-joined" };
  if (feedback.audioSegments.length === 0) {
    return { outcome: "no-narrated-recording" };
  }

  const segmentFiles = await readSegmentFiles(storage, feedback.audioSegments);

  let remuxed: RemuxedAudio;
  try {
    remuxed = await remux(segmentFiles);
  } catch (error) {
    if (!(error instanceof UnreadableAudioError)) throw error;
    // Never the audio itself: the message names the segment and the cause.
    console.error(
      `Narrated Recording audio cannot be joined (feedbackId=${feedbackId}): ${error.message}`,
    );
    return { outcome: "unreadable" };
  }

  const extension = getJoinedAudioExtension(remuxed.contentType);
  const key = `feedback-audio/${feedback.projectId}/${crypto.randomUUID()}.${extension}`;
  const body = Buffer.from(remuxed.bytes);
  await storage.put({ key, body, contentType: remuxed.contentType });

  const segmentAssetIds = feedback.audioSegments.map(({ asset }) => asset.id);
  let joinedAudioId: string;
  try {
    joinedAudioId = await db.$transaction(async (tx) => {
      const asset = await tx.asset.create({
        data: {
          key,
          filename: `audio.${extension}`,
          mimeType: remuxed.contentType,
          size: BigInt(body.length),
          bucket: storage.bucket,
          provider: storage.provider,
        },
        select: { id: true },
      });
      // Conditional, so a Feedback deleted, a Recording removed or a joined
      // file linked since the first read leaves nothing behind.
      const linked = await tx.feedback.updateMany({
        where: {
          id: feedbackId,
          recordingForm: "narrated",
          recordingId: { not: null },
          joinedAudioId: null,
        },
        data: {
          joinedAudioId: asset.id,
          joinedAudioContentType: remuxed.contentType,
          joinedAudioDurationMs: remuxed.durationMs,
          audioMap: remuxed.audioMap,
        },
      });
      if (linked.count === 0) throw new FeedbackChangedError();
      await tx.feedbackAudioSegment.deleteMany({ where: { feedbackId } });
      await tx.asset.deleteMany({ where: { id: { in: segmentAssetIds } } });
      return asset.id;
    });
  } catch (error) {
    await storage.deleteMany([key]).catch((cleanupError: unknown) => {
      console.error(
        `Failed to delete an unlinked joined audio file (key=${key}):`,
        cleanupError,
      );
    });
    if (error instanceof FeedbackChangedError) {
      return { outcome: "no-narrated-recording" };
    }
    throw error;
  }

  // Best-effort: the rows are gone, so a file left here is only an orphan.
  const segmentKeys = feedback.audioSegments.map(({ asset }) => asset.key);
  try {
    const { errors } = await storage.deleteMany(segmentKeys);
    for (const failed of errors) {
      console.error(`Failed to delete an audio segment (key=${failed.key}).`);
    }
  } catch (error) {
    console.error(
      `Failed to delete ${segmentKeys.length} audio segments:`,
      error,
    );
  }

  return { outcome: "joined", joinedAudioId };
}
