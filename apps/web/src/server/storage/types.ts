import type { Router } from "@better-upload/server";
import type { SignedDownload } from "./download-headers";

export type StorageObject = { bucket: string; key: string };

// What storage reports about a stored object, `null` when it is absent.
export type StoredObjectInfo = { size: number; contentType: string } | null;

export type SignedReadOptions = { download?: SignedDownload };

export type SignedUpload = { contentType: string; size: number };

export type StorageBackend = {
  put(
    object: StorageObject & { body: Buffer<ArrayBuffer>; contentType: string },
  ): Promise<void>;
  copy(source: StorageObject, destination: StorageObject): Promise<void>;
  delete(object: StorageObject): Promise<void>;
  head(object: StorageObject): Promise<StoredObjectInfo>;
  // The stored bytes, `null` when the object is absent.
  get(object: StorageObject): Promise<Buffer | null>;
  // At most the first `length` bytes, `null` when the object is absent.
  getStart(object: StorageObject, length: number): Promise<Buffer | null>;
  deleteMany(
    bucket: string,
    keys: string[],
  ): Promise<{
    errors: { key: string; code: string; message: string }[];
  }>;
  // With `download`, the read answers as a download under that file name and
  // with that content type; without it, the read behaves as it always has.
  getSignedUrl(
    object: StorageObject,
    expiresIn: number,
    options?: SignedReadOptions,
  ): Promise<string>;
  // One `PUT` whose `Content-Type` and `Content-Length` must be exactly these.
  getSignedUploadUrl(
    object: StorageObject,
    upload: SignedUpload,
    expiresIn: number,
  ): Promise<string>;
  uploadClient: Router["client"];
};
