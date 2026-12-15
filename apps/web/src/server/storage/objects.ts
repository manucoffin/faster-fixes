import "server-only";

import { createStorage } from "@/server/storage";
import { getStorageBucket } from "./config";
import type { SignedReadOptions } from "./types";

export async function putStorageObject({
  key,
  body,
  contentType,
}: {
  key: string;
  body: Buffer<ArrayBuffer>;
  contentType: string;
}) {
  return createStorage().put({
    bucket: getStorageBucket(),
    key,
    body,
    contentType,
  });
}

export async function copyStorageObject({
  sourceKey,
  destinationKey,
}: {
  sourceKey: string;
  destinationKey: string;
}) {
  const bucket = getStorageBucket();
  return createStorage().copy(
    { bucket, key: sourceKey },
    { bucket, key: destinationKey },
  );
}

export async function deleteStorageObject({ key }: { key: string }) {
  return createStorage().delete({ bucket: getStorageBucket(), key });
}

export async function headStorageObject({ key }: { key: string }) {
  return createStorage().head({ bucket: getStorageBucket(), key });
}

export async function getStorageObject({ key }: { key: string }) {
  return createStorage().get({ bucket: getStorageBucket(), key });
}

export async function deleteStorageObjects(keys: string[]) {
  return createStorage().deleteMany(getStorageBucket(), keys);
}

export function getStorageObjectUrl(
  { key }: { key: string },
  expiresIn = 3600,
  options?: SignedReadOptions,
) {
  const object = { bucket: getStorageBucket(), key };
  // A read without options is signed exactly as before this option existed.
  return options
    ? createStorage().getSignedUrl(object, expiresIn, options)
    : createStorage().getSignedUrl(object, expiresIn);
}
