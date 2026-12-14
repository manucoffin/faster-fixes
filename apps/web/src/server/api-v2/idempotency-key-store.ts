import { prisma } from "@workspace/db";

/** How long a key is remembered after the request that first used it. */
const IDEMPOTENCY_KEY_RETENTION_MS = 24 * 60 * 60 * 1000;

export type StoredResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

export type IdempotencyKeyRecord =
  | { state: "running"; fingerprint: string }
  | { state: "completed"; fingerprint: string; response: StoredResponse };

type ClaimInput = {
  tokenId: string;
  key: string;
  fingerprint: string;
  now?: Date;
};

/**
 * Takes the key for a request: `claimed` when this request is the first to
 * use it in 24 hours, otherwise the record the first one left.
 */
export async function claimIdempotencyKey({
  tokenId,
  key,
  fingerprint,
  now = new Date(),
}: ClaimInput): Promise<
  { claimed: true } | { claimed: false; record: IdempotencyKeyRecord }
> {
  // An expired record no longer holds the key, even before the purge runs.
  await prisma.apiIdempotencyKey.deleteMany({
    where: { tokenId, key, expiresAt: { lte: now } },
  });

  // `ON CONFLICT DO NOTHING` on the unique (token, key): of two concurrent
  // requests, exactly one inserts.
  const { count } = await prisma.apiIdempotencyKey.createMany({
    data: {
      tokenId,
      key,
      fingerprint,
      state: "running",
      expiresAt: new Date(now.getTime() + IDEMPOTENCY_KEY_RETENTION_MS),
    },
    skipDuplicates: true,
  });
  if (count === 1) return { claimed: true };

  const row = await prisma.apiIdempotencyKey.findUnique({
    where: { tokenId_key: { tokenId, key } },
  });
  // Released between the insert and the read: the first request failed, so
  // this one may take the key on its next try.
  if (!row) return claimIdempotencyKey({ tokenId, key, fingerprint, now });

  if (row.state !== "completed" || row.responseStatus === null) {
    return {
      claimed: false,
      record: { state: "running", fingerprint: row.fingerprint },
    };
  }
  return {
    claimed: false,
    record: {
      state: "completed",
      fingerprint: row.fingerprint,
      response: {
        status: row.responseStatus,
        headers: (row.responseHeaders ?? {}) as Record<string, string>,
        body: row.responseBody ?? "",
      },
    },
  };
}

/** Stores the response the first request answered, for its retries. */
export async function completeIdempotencyKey(
  tokenId: string,
  key: string,
  response: StoredResponse,
) {
  await prisma.apiIdempotencyKey.update({
    where: { tokenId_key: { tokenId, key } },
    data: {
      state: "completed",
      responseStatus: response.status,
      responseHeaders: response.headers,
      responseBody: response.body,
    },
  });
}

/** Frees the key after an answer a retry should not get replayed. */
export async function releaseIdempotencyKey(tokenId: string, key: string) {
  await prisma.apiIdempotencyKey.deleteMany({
    where: { tokenId, key, state: "running" },
  });
}
