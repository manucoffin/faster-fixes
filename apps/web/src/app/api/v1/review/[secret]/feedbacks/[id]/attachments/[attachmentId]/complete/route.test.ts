/**
 * Contract tests for
 * `POST /api/v1/review/:secret/feedbacks/:id/attachments/:attachmentId/complete`,
 * the last upload step of the Share link page. They assert on responses and
 * on what was stored.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockRateLimit,
  CREATED_AT,
  FEEDBACK_ID,
  feedbackRow,
  ORGANIZATION_ID,
  OTHER_REVIEWER_SECRET,
  otherReviewerRow,
  resetReviewApiDoubles,
  REVIEWER_ID,
  reviewApiTables,
  reviewRequest,
  reviewRouteParams,
  reviewUrl,
} from "../../../../../../_helpers/review-api-test-doubles";

const storedFiles = new Map<string, Buffer>();

vi.mock("@workspace/db", async () => {
  const { reviewApiPrisma } =
    await import("../../../../../../_helpers/review-api-test-doubles");
  return { prisma: reviewApiPrisma };
});
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?signed`),
  getStorageObjectStart: ({ key }: { key: string }, length: number) =>
    Promise.resolve(storedFiles.get(key)?.subarray(0, length) ?? null),
  deleteStorageObject: ({ key }: { key: string }) => {
    storedFiles.delete(key);
    return Promise.resolve();
  },
}));

const { POST } = await import("./route");

const ATTACHMENT_ID = "attachment_1";
const KEY = `attachments/${ORGANIZATION_ID}/${ATTACHMENT_ID}/file`;

function uploadingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ATTACHMENT_ID,
    organizationId: ORGANIZATION_ID,
    filename: "brief.pdf",
    contentType: "application/pdf",
    size: 9,
    state: "uploading",
    feedbackId: null,
    commentId: null,
    comment: null,
    uploaderKind: "reviewer",
    uploaderUserId: null,
    uploaderReviewerId: REVIEWER_ID,
    uploaderTokenId: null,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

function complete(init: { reviewerSecret?: string | null } = {}) {
  return POST(
    reviewRequest(
      reviewUrl(
        `/feedbacks/${FEEDBACK_ID}/attachments/${ATTACHMENT_ID}/complete`,
      ),
      { method: "POST", ...init },
    ),
    reviewRouteParams({ id: FEEDBACK_ID, attachmentId: ATTACHMENT_ID }),
  );
}

describe("POST /api/v1/review/:secret/feedbacks/:id/attachments/:attachmentId/complete", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
    storedFiles.clear();
    reviewApiTables.reviewers.push(otherReviewerRow());
    reviewApiTables.feedbacks = [feedbackRow()];
    reviewApiTables.attachments = [uploadingRow()];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("makes the Attachment ready and returns it as a chip draws it", async () => {
    storedFiles.set(KEY, Buffer.from("%PDF-1.7\n"));

    const response = await complete();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      id: ATTACHMENT_ID,
      filename: "brief.pdf",
      contentType: "application/pdf",
      size: 9,
      url: `https://storage.test/${KEY}?signed`,
    });
    expect(reviewApiTables.attachments[0]?.state).toBe("ready");
  });

  it("answers 409 while no file was sent to the upload URL", async () => {
    const response = await complete();

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      code: "attachment_not_uploaded",
    });
    expect(reviewApiTables.attachments[0]?.state).toBe("uploading");
  });

  it("removes a file whose content does not match its type", async () => {
    storedFiles.set(KEY, Buffer.from("MZ\x90\x00binary"));

    const response = await complete();

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: "attachment_type_mismatch",
    });
    expect(reviewApiTables.attachments).toEqual([]);
    expect(storedFiles.has(KEY)).toBe(false);
  });

  it("answers 404 to a Reviewer who did not reserve the Attachment", async () => {
    storedFiles.set(KEY, Buffer.from("%PDF-1.7\n"));

    const response = await complete({ reviewerSecret: OTHER_REVIEWER_SECRET });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      code: "attachment_not_found",
    });
    expect(reviewApiTables.attachments[0]?.state).toBe("uploading");
  });

  it("answers 401 reviewer_required without a Reviewer secret", async () => {
    const response = await complete({ reviewerSecret: null });

    expect(response.status).toBe(401);
  });

  it("answers 429 once the Video's read limit is spent", async () => {
    blockRateLimit();

    expect((await complete()).status).toBe(429);
  });
});
