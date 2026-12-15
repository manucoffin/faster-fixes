import "server-only";

import { aws, cloudflare, custom } from "@better-upload/server/clients";
import {
  copyObject,
  deleteObject,
  deleteObjects,
  presignGetObject,
  putObject,
} from "@better-upload/server/helpers";
import { getStorageRegion } from "./config";
import {
  assertDownloadContentType,
  formatAttachmentContentDisposition,
} from "./download-headers";
import type {
  SignedReadOptions,
  SignedUpload,
  StorageBackend,
  StorageObject,
} from "./types";

function createS3Client(provider: "s3" | "r2") {
  if (provider === "r2") {
    return cloudflare({
      accountId: process.env.R2_ACCOUNT_ID ?? "",
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    });
  }
  const credentials = {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "",
    region: getStorageRegion(),
  };
  const endpoint = process.env.STORAGE_ENDPOINT;
  if (!endpoint) return aws(credentials);
  const url = new URL(endpoint);
  return custom({
    ...credentials,
    host: url.host,
    secure: url.protocol === "https:",
    forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE !== "false",
  });
}

export class S3Storage implements StorageBackend {
  private cachedClient: ReturnType<typeof createS3Client> | undefined;

  constructor(private provider: "s3" | "r2") {}

  // Credentials are resolved on first use, so builds need no storage account.
  get uploadClient() {
    return (this.cachedClient ??= createS3Client(this.provider));
  }

  put(object: Parameters<StorageBackend["put"]>[0]) {
    return putObject(this.uploadClient, object);
  }

  copy(source: StorageObject, destination: StorageObject) {
    return copyObject(this.uploadClient, { source, destination });
  }

  delete(object: StorageObject) {
    return deleteObject(this.uploadClient, object);
  }

  // Not `headObject` from the helpers: a HEAD response has no body, so its
  // error parser cannot tell a missing object from any other failure.
  async head({ bucket, key }: StorageObject) {
    const response = await this.uploadClient.s3.fetch(
      `${this.uploadClient.buildBucketUrl(bucket)}/${key}`,
      { method: "HEAD", aws: { signQuery: true, allHeaders: true } },
    );
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`HeadObject failed with status ${response.status}.`);
    }
    return {
      size: Number(response.headers.get("content-length") ?? 0),
      contentType: response.headers.get("content-type") ?? "",
    };
  }

  async get({ bucket, key }: StorageObject) {
    const response = await this.uploadClient.s3.fetch(
      `${this.uploadClient.buildBucketUrl(bucket)}/${key}`,
      { method: "GET", aws: { signQuery: true, allHeaders: true } },
    );
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`GetObject failed with status ${response.status}.`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  async getStart({ bucket, key }: StorageObject, length: number) {
    const response = await this.uploadClient.s3.fetch(
      `${this.uploadClient.buildBucketUrl(bucket)}/${key}`,
      {
        method: "GET",
        headers: { range: `bytes=0-${length - 1}` },
        aws: { signQuery: true, allHeaders: true },
      },
    );
    if (response.status === 404) return null;
    // `416`: the object is empty, so there is no first byte to range over.
    if (response.status === 416) return Buffer.alloc(0);
    if (!response.ok) {
      throw new Error(`GetObject failed with status ${response.status}.`);
    }
    return Buffer.from(await response.arrayBuffer()).subarray(0, length);
  }

  // Not a helper of Better Upload: its presigned PUT is internal to its
  // routes. The same request, with both headers signed, so the storage
  // refuses any other type or size.
  async getSignedUploadUrl(
    object: StorageObject,
    { contentType, size }: SignedUpload,
    expiresIn: number,
  ) {
    const url = new URL(
      `${this.uploadClient.buildBucketUrl(object.bucket)}/${object.key}`,
    );
    url.searchParams.set("X-Amz-Expires", String(expiresIn));
    url.searchParams.set("X-Amz-Content-Sha256", "UNSIGNED-PAYLOAD");
    const signed = await this.uploadClient.s3.sign(url.href, {
      method: "PUT",
      headers: {
        "content-length": String(size),
        "content-type": assertDownloadContentType(contentType),
      },
      aws: { signQuery: true, allHeaders: true },
    });
    return signed.url;
  }

  deleteMany(bucket: string, keys: string[]) {
    return deleteObjects(this.uploadClient, {
      bucket,
      objects: keys.map((key) => ({ key })),
      quiet: true,
    });
  }

  async getSignedUrl(
    object: StorageObject,
    expiresIn: number,
    options?: SignedReadOptions,
  ) {
    const download = options?.download;
    if (!download) {
      return presignGetObject(this.uploadClient, { ...object, expiresIn });
    }
    // Not `presignGetObject`: it cannot add the response overrides, which must
    // be signed with the rest of the query.
    const url = new URL(
      `${this.uploadClient.buildBucketUrl(object.bucket)}/${object.key}`,
    );
    url.searchParams.set("X-Amz-Expires", String(expiresIn));
    url.searchParams.set(
      "response-content-disposition",
      formatAttachmentContentDisposition(download.filename),
    );
    url.searchParams.set(
      "response-content-type",
      assertDownloadContentType(download.contentType),
    );
    const signed = await this.uploadClient.s3.sign(url.href, {
      method: "GET",
      aws: { signQuery: true, allHeaders: true },
    });
    return signed.url;
  }
}
