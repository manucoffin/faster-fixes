import { createAsset } from "@/server/storage/create-asset";
import {
  deleteStorageObjects,
  putStorageObject,
} from "@/server/storage/objects";
import { prisma } from "@workspace/db";
import crypto from "crypto";
import { AUDIO_CONTAINER_EXTENSIONS } from "./create-narrated-recording-feedback.schema";

type ObjectToStore = {
  key: string;
  filename: string;
  contentType: string;
  /** As the Widget sent it, never decompressed or decoded here. */
  body: Buffer<ArrayBuffer>;
};

type CreateNarratedRecordingAssetsInput = {
  projectId: string;
  /** The gzipped events file. */
  events: Buffer<ArrayBuffer>;
  /** In the order of the Recording's audio segments. */
  audio: {
    container: keyof typeof AUDIO_CONTAINER_EXTENSIONS;
    body: Buffer<ArrayBuffer>;
  }[];
};

/**
 * Stores a narrated Recording's events in the Project's Recordings folder and
 * every audio segment in a folder of its own, each with the Asset that points
 * at it. All or nothing: if one object or Asset fails, what was already stored
 * is deleted best-effort and the error is rethrown.
 */
export async function createNarratedRecordingAssets({
  projectId,
  events,
  audio,
}: CreateNarratedRecordingAssetsInput) {
  const storedKeys: string[] = [];
  const assetIds: string[] = [];

  const storeObject = async (object: ObjectToStore) => {
    // Noted before the write, so a write that failed halfway is cleaned too.
    storedKeys.push(object.key);
    await putStorageObject(object);
    const asset = await createAsset({
      key: object.key,
      filename: object.filename,
      mimeType: object.contentType,
      size: BigInt(object.body.length),
    });
    assetIds.push(asset.id);
    return asset.id;
  };

  const objects: ObjectToStore[] = [
    {
      key: `feedback-recordings/${projectId}/${crypto.randomUUID()}.gz`,
      filename: "recording.gz",
      contentType: "application/gzip",
      body: events,
    },
    ...audio.map(({ container, body }) => {
      const extension = AUDIO_CONTAINER_EXTENSIONS[container];
      return {
        key: `feedback-audio/${projectId}/${crypto.randomUUID()}.${extension}`,
        filename: `audio.${extension}`,
        contentType: container,
        body,
      };
    }),
  ];

  // Settled rather than raced, so every write has ended before the cleanup.
  const results = await Promise.allSettled(objects.map(storeObject));
  const ids: string[] = [];
  for (const result of results) {
    if (result.status === "rejected") {
      await discardStoredObjects(storedKeys, assetIds);
      throw result.reason;
    }
    ids.push(result.value);
  }

  const [eventsId = "", ...audioAssetIds] = ids;
  return { eventsId, audioAssetIds };
}

async function discardStoredObjects(keys: string[], assetIds: string[]) {
  await Promise.allSettled([
    deleteStorageObjects(keys),
    prisma.asset.deleteMany({ where: { id: { in: assetIds } } }),
  ]);
}

export type CreateNarratedRecordingAssetsOutput = Awaited<
  ReturnType<typeof createNarratedRecordingAssets>
>;
