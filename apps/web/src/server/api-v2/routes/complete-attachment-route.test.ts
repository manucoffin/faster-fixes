import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiV2Prisma,
  apiV2Request,
  attachmentAssetRows,
  attachmentRows,
  ORGANIZATION_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

// The storage double: the files sent to an upload URL, by key.
const storedFiles = new Map<string, Buffer>();
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectStart: ({ key }: { key: string }, length: number) =>
    Promise.resolve(storedFiles.get(key)?.subarray(0, length) ?? null),
  deleteStorageObject: ({ key }: { key: string }) => {
    storedFiles.delete(key);
    return Promise.resolve();
  },
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?signed`),
}));

const { apiV2App } = await import("../app");

const ATTACHMENT_ID = "attachment_1";
const KEY = `attachments/${ORGANIZATION_ID}/${ATTACHMENT_ID}/file`;
const PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
]);

function reserve(overrides: Record<string, unknown> = {}) {
  attachmentRows.push({
    id: ATTACHMENT_ID,
    organizationId: ORGANIZATION_ID,
    filename: "logo.png",
    contentType: "image/png",
    size: PNG.length,
    state: "uploading",
    feedbackId: null,
    commentId: null,
    comment: null,
    createdAt: new Date("2026-12-15T10:00:00.000Z"),
    updatedAt: new Date("2026-12-15T10:00:00.000Z"),
    uploaderKind: "api",
    uploaderTokenId: API_TOKEN_ID,
    uploaderUserId: null,
    uploaderReviewerId: null,
    ...overrides,
  });
}

function complete(id = ATTACHMENT_ID, headers?: Record<string, string>) {
  return apiV2App.request(
    apiV2Request(`/attachments/${id}/complete`, { method: "POST", headers }),
  );
}

async function codeOf(response: Response) {
  return ((await response.json()) as { code: string }).code;
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  vi.stubEnv("STORAGE_PROVIDER", "local");
  storedFiles.clear();
  seedApiTokenScopes(["feedbacks:write"]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/attachments/{id}/complete", () => {
  it("makes the Attachment ready, records its file and answers a signed read", async () => {
    reserve();
    storedFiles.set(KEY, PNG);

    const response = await complete();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(
      expect.objectContaining({
        id: ATTACHMENT_ID,
        filename: "logo.png",
        content_type: "image/png",
        status: "ready",
        feedback_id: null,
        comment_id: null,
        url: `https://storage.test/${KEY}?signed`,
        url_expires_at: expect.any(String),
      }),
    );
    expect(attachmentAssetRows).toEqual([
      expect.objectContaining({ key: KEY, mimeType: "image/png" }),
    ]);
  });

  it("answers the same 200 when called again on a ready Attachment", async () => {
    reserve();
    storedFiles.set(KEY, PNG);
    const first = await complete();

    const second = await complete();

    expect(second.status).toBe(200);
    // Each answer signs a fresh read; the rest is the same.
    const { url_expires_at: _first, ...firstBody } =
      (await first.json()) as Record<string, unknown>;
    const { url_expires_at: _second, ...secondBody } =
      (await second.json()) as Record<string, unknown>;
    expect(secondBody).toEqual(firstBody);
    expect(attachmentAssetRows).toHaveLength(1);
  });

  it("answers 409 attachment_not_uploaded when no file was sent", async () => {
    reserve();

    const response = await complete();

    expect(response.status).toBe(409);
    expect(await codeOf(response)).toBe("attachment_not_uploaded");
    expect(attachmentRows[0]?.state).toBe("uploading");
  });

  it("answers 400 attachment_type_mismatch, deletes the file and the Attachment, and the id then answers 404", async () => {
    reserve();
    storedFiles.set(KEY, Buffer.from("%PDF-1.7 not an image"));

    const response = await complete();

    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("attachment_type_mismatch");
    expect(storedFiles.has(KEY)).toBe(false);
    expect(attachmentRows).toHaveLength(0);
    expect((await complete()).status).toBe(404);
  });

  it("answers 404 to a token that did not create the Attachment", async () => {
    reserve({ uploaderTokenId: "token_2" });
    storedFiles.set(KEY, PNG);

    const response = await complete();

    expect(response.status).toBe(404);
    expect(attachmentRows[0]?.state).toBe("uploading");
  });

  it("answers 404 for an Attachment a Member uploaded", async () => {
    reserve({
      uploaderKind: "user",
      uploaderTokenId: null,
      uploaderUserId: "user_1",
    });
    storedFiles.set(KEY, PNG);

    expect((await complete()).status).toBe(404);
  });

  it("refuses a token holding only the legacy `feedbacks:create`", async () => {
    reserve();
    storedFiles.set(KEY, PNG);
    seedApiTokenScopes(["feedbacks:create"]);

    const response = await complete();

    expect(response.status).toBe(403);
    expect(await codeOf(response)).toBe("insufficient_scope");
  });

  it("charges one write", async () => {
    reserve();
    storedFiles.set(KEY, PNG);

    await complete();

    const charged = apiV2Prisma.$queryRaw.mock.calls.map((call: unknown[]) =>
      call
        .slice(1)
        .find((value) => typeof value === "string" && value.startsWith("v1:")),
    );
    expect(charged).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
  });

  it("replays the first response for a repeated `Idempotency-Key`", async () => {
    reserve();
    storedFiles.set(KEY, PNG);
    const headers = { "Idempotency-Key": "complete-1" };

    const first = await complete(ATTACHMENT_ID, headers);
    const second = await complete(ATTACHMENT_ID, headers);

    expect(second.status).toBe(200);
    expect(second.headers.get("Idempotent-Replayed")).toBe("true");
    expect(await second.json()).toEqual(await first.json());
  });
});
