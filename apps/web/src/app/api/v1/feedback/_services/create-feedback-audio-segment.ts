import { createAsset } from "@/server/storage/create-asset";
import { putStorageObject } from "@/server/storage/objects";
import crypto from "crypto";
import { AUDIO_CONTAINER_EXTENSIONS } from "./create-narrated-recording-feedback.schema";

type CreateFeedbackAudioSegmentInput = {
  projectId: string;
  container: keyof typeof AUDIO_CONTAINER_EXTENSIONS;
  /** The segment as the browser wrote it, never decoded here. */
  body: Buffer<ArrayBuffer>;
};

/**
 * Stores one audio segment of a narrated Recording in a folder of its own per
 * Project and records the Asset that points at it.
 */
export async function createFeedbackAudioSegment({
  projectId,
  container,
  body,
}: CreateFeedbackAudioSegmentInput) {
  const extension = AUDIO_CONTAINER_EXTENSIONS[container];
  const key = `feedback-audio/${projectId}/${crypto.randomUUID()}.${extension}`;

  await putStorageObject({ key, body, contentType: container });

  const asset = await createAsset({
    key,
    filename: `audio.${extension}`,
    mimeType: container,
    size: BigInt(body.length),
  });

  return asset.id;
}

export type CreateFeedbackAudioSegmentOutput = Awaited<
  ReturnType<typeof createFeedbackAudioSegment>
>;
