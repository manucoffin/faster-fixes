/**
 * Contract tests for `POST /api/v1/review/:secret/feedbacks/:id/attachments`,
 * the first upload step of the Share link page. They assert on responses and
 * on what was reserved.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  attachmentStorage,
  blockRateLimit,
  FEEDBACK_ID,
  feedbackRow,
  ORGANIZATION_ID,
  OTHER_REVIEWER_ID,
  OTHER_REVIEWER_NAME,
  OTHER_REVIEWER_SECRET,
  otherReviewerRow,
  resetReviewApiDoubles,
  REVIEWER_ID,
  reviewApiTables,
  reviewRequest,
  reviewRouteParams,
  reviewUrl,
  videoRow,
} from "../../../../_helpers/review-api-test-doubles";

vi.mock("@workspace/db", async () => {
  const { reviewApiPrisma } =
    await import("../../../../_helpers/review-api-test-doubles");
  return { prisma: reviewApiPrisma };
});
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUploadUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?upload`),
}));

const { POST } = await import("./route");

const brief = {
  filename: "brief.pdf",
  contentType: "application/pdf",
  size: 2_000_000,
};

type Init = { reviewerSecret?: string | null };

function reserve(body: unknown = brief, init: Init = {}, id = FEEDBACK_ID) {
  return POST(
    reviewRequest(reviewUrl(`/feedbacks/${id}/attachments`), {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
      ...init,
    }),
    reviewRouteParams({ id }),
  );
}

describe("POST /api/v1/review/:secret/feedbacks/:id/attachments", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
    reviewApiTables.reviewers.push(otherReviewerRow());
    reviewApiTables.feedbacks = [
      feedbackRow(),
      feedbackRow({
        id: "feedback_2",
        reviewerId: OTHER_REVIEWER_ID,
        reviewer: { id: OTHER_REVIEWER_ID, name: OTHER_REVIEWER_NAME },
      }),
    ];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reserves an Attachment uploaded by the Feedback's Reviewer and returns its upload URL", async () => {
    const response = await reserve();

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      attachmentId: "attachment_1",
      uploadUrl: `https://storage.test/attachments/${ORGANIZATION_ID}/attachment_1/file?upload`,
    });
    expect(reviewApiTables.attachments).toEqual([
      expect.objectContaining({
        organizationId: ORGANIZATION_ID,
        filename: "brief.pdf",
        state: "uploading",
        uploaderKind: "reviewer",
        uploaderReviewerId: REVIEWER_ID,
        feedbackId: null,
        commentId: null,
      }),
    ]);
  });

  it("reserves while annotations are closed", async () => {
    reviewApiTables.videos = [videoRow({ annotationsOpen: false })];

    expect((await reserve()).status).toBe(201);
  });

  it("takes a file up to 25 MB", async () => {
    expect((await reserve({ ...brief, size: 25_000_000 })).status).toBe(201);
  });

  it("refuses an upload under another Reviewer's Feedback with 403", async () => {
    const response = await reserve(brief, {}, "feedback_2");

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error:
        "Only the Reviewer who wrote this Feedback can add files under it.",
      code: "not_feedback_reviewer",
    });
    expect(reviewApiTables.attachments).toEqual([]);
  });

  it("lets the other Reviewer upload under their own Feedback", async () => {
    const response = await reserve(
      brief,
      { reviewerSecret: OTHER_REVIEWER_SECRET },
      "feedback_2",
    );

    expect(response.status).toBe(201);
    expect(reviewApiTables.attachments[0]).toMatchObject({
      uploaderReviewerId: OTHER_REVIEWER_ID,
    });
  });

  it.each([
    [
      "a type outside the closed list",
      { filename: "logo.svg", contentType: "image/svg+xml" },
      "This file type is not supported.",
    ],
    [
      "an extension the type does not accept",
      { filename: "setup.exe" },
      "This file type is not supported.",
    ],
    ["a file over 25 MB", { size: 25_000_001 }, "Files must be 25 MB or less."],
  ])("refuses %s with its sentence", async (_case, override, sentence) => {
    const response = await reserve({ ...brief, ...override });

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: sentence,
      code: "invalid_request",
    });
    expect(reviewApiTables.attachments).toEqual([]);
  });

  it("refuses a full Attachment storage with the neutral sentence", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    attachmentStorage.readyBytes = 99_000_000;

    const response = await reserve();

    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: string; code: string };
    expect(body).toEqual({
      error: "brief.pdf could not be added.",
      code: "upload_refused",
    });
    expect(body.error).not.toMatch(/plan|organization/i);
    expect(reviewApiTables.attachments).toEqual([]);
  });

  it("answers 401 reviewer_required without a Reviewer secret", async () => {
    const response = await reserve(brief, { reviewerSecret: null });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      code: "reviewer_required",
    });
    expect(reviewApiTables.attachments).toEqual([]);
  });

  it("answers 404 feedback_not_found for an unknown Feedback", async () => {
    const response = await reserve(brief, {}, "feedback_gone");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      code: "feedback_not_found",
    });
  });

  it("answers 404 link_not_found for a replaced Share link", async () => {
    reviewApiTables.videos = [videoRow({ shareTokenHash: "a_newer_hash" })];

    const response = await reserve();

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      code: "link_not_found",
    });
  });

  it("answers 429 once the Video's submit limit is spent", async () => {
    blockRateLimit();

    const response = await reserve();

    expect(response.status).toBe(429);
    expect(reviewApiTables.attachments).toEqual([]);
  });
});
