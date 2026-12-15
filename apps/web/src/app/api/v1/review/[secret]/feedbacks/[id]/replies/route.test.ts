/**
 * Contract tests for `POST /api/v1/review/:secret/feedbacks/:id/replies`, a
 * Reviewer replying under their own Feedback from the Share link page. They
 * assert on responses and on the rows the doubles hold afterwards.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  blockRateLimit,
  COMMENT_CREATED_AT,
  FEEDBACK_ID,
  feedbackRow,
  OTHER_REVIEWER_ID,
  OTHER_REVIEWER_NAME,
  ORGANIZATION_ID,
  OTHER_REVIEWER_SECRET,
  otherReviewerRow,
  readAttachmentRow,
  resetReviewApiDoubles,
  REVIEWER_ID,
  REVIEWER_NAME,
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
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?signed`),
}));

const { POST } = await import("./route");

type Init = { reviewerSecret?: string | null };

function postReply(body: unknown, init: Init = {}, id = FEEDBACK_ID) {
  return POST(
    reviewRequest(reviewUrl(`/feedbacks/${id}/replies`), {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json" },
      ...init,
    }),
    reviewRouteParams({ id }),
  );
}

describe("POST /api/v1/review/:secret/feedbacks/:id/replies", () => {
  beforeEach(() => {
    resetReviewApiDoubles();
    reviewApiTables.reviewers.push(otherReviewerRow());
    reviewApiTables.feedbacks = [
      feedbackRow({ awaitingReplySince: null }),
      feedbackRow({
        id: "feedback_2",
        reviewerId: OTHER_REVIEWER_ID,
        reviewer: { id: OTHER_REVIEWER_ID, name: OTHER_REVIEWER_NAME },
        awaitingReplySince: null,
      }),
    ];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("stores a Reply by the Feedback's Reviewer and answers it shaped for the page", async () => {
    const response = await postReply({ body: "Yes, at **0:42**." });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: "comment_1",
      body: "Yes, at **0:42**.",
      createdAt: COMMENT_CREATED_AT.toISOString(),
      author: { kind: "reviewer", name: REVIEWER_NAME },
      attachments: [],
    });
    expect(reviewApiTables.comments).toEqual([
      expect.objectContaining({
        feedbackId: FEEDBACK_ID,
        visibility: "reviewer",
        body: "Yes, at **0:42**.",
        authorKind: "reviewer",
        authorReviewerId: REVIEWER_ID,
        authorName: REVIEWER_NAME,
      }),
    ]);
  });

  it("puts the Feedback in the Awaiting reply state", async () => {
    await postReply({ body: "Still there." });

    expect(reviewApiTables.feedbacks[0]?.awaitingReplySince).toEqual(
      COMMENT_CREATED_AT,
    );
  });

  it("stores a Reply as a Reply even when an Internal note is asked for", async () => {
    await postReply({ body: "Hello.", visibility: "internal" });

    expect(reviewApiTables.comments[0]?.visibility).toBe("reviewer");
  });

  it("refuses a Reply under another Reviewer's Feedback with 403", async () => {
    const response = await postReply({ body: "Me too." }, {}, "feedback_2");

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: "Only the Reviewer who wrote this Feedback can reply under it.",
      code: "not_feedback_reviewer",
    });
    expect(reviewApiTables.comments).toEqual([]);
  });

  it("lets the other Reviewer reply under their own Feedback", async () => {
    const response = await postReply(
      { body: "Thanks." },
      { reviewerSecret: OTHER_REVIEWER_SECRET },
      "feedback_2",
    );

    expect(response.status).toBe(201);
    expect(reviewApiTables.comments[0]).toMatchObject({
      feedbackId: "feedback_2",
      authorReviewerId: OTHER_REVIEWER_ID,
    });
  });

  it("accepts a Reply while annotations are closed", async () => {
    reviewApiTables.videos = [videoRow({ annotationsOpen: false })];

    const response = await postReply({ body: "Still broken." });

    expect(response.status).toBe(201);
    expect(reviewApiTables.comments).toHaveLength(1);
  });

  it("answers 401 reviewer_required without a Reviewer secret", async () => {
    const response = await postReply(
      { body: "Hello." },
      { reviewerSecret: null },
    );

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      code: "reviewer_required",
    });
    expect(reviewApiTables.comments).toEqual([]);
  });

  it("answers 404 feedback_not_found for an unknown Feedback", async () => {
    const response = await postReply({ body: "Hello." }, {}, "feedback_gone");

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      code: "feedback_not_found",
    });
  });

  it("answers 404 link_not_found for a replaced Share link", async () => {
    reviewApiTables.videos = [videoRow({ shareTokenHash: "a_newer_hash" })];

    const response = await postReply({ body: "Hello." });

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      code: "link_not_found",
    });
  });

  it.each([
    ["an empty body", { body: "   " }],
    ["no body field", {}],
    ["a body over 10,000 characters", { body: "a".repeat(10_001) }],
    ["a body that is not JSON", "not json"],
  ])("answers 400 invalid_request for %s", async (_label, body) => {
    const response = await postReply(body);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      code: "invalid_request",
    });
    expect(reviewApiTables.comments).toEqual([]);
  });

  describe("with Attachments", () => {
    // A `ready` upload of the known Reviewer, not attached yet.
    function upload(id: string, overrides: Record<string, unknown> = {}) {
      return readAttachmentRow(id, {
        uploaderKind: "reviewer",
        uploaderUserId: null,
        uploaderReviewerId: REVIEWER_ID,
        uploaderTokenId: null,
        ...overrides,
      });
    }

    beforeEach(() => {
      reviewApiTables.attachments = [
        upload("attachment_1"),
        upload("attachment_2", {
          filename: "logo.png",
          contentType: "image/png",
          size: 40_000,
        }),
      ];
    });

    it("attaches the Reviewer's uploads and answers them signed", async () => {
      const response = await postReply({
        body: "Here they are.",
        attachmentIds: ["attachment_1", "attachment_2"],
      });

      expect(response.status).toBe(201);
      const reply = (await response.json()) as { attachments: unknown[] };
      expect(reply.attachments).toEqual([
        {
          id: "attachment_1",
          filename: "brief.pdf",
          contentType: "application/pdf",
          size: 120_000,
          url: `https://storage.test/attachments/${ORGANIZATION_ID}/attachment_1/file?signed`,
        },
        expect.objectContaining({ id: "attachment_2", filename: "logo.png" }),
      ]);
      expect(reviewApiTables.attachments).toEqual([
        expect.objectContaining({ commentId: "comment_1" }),
        expect.objectContaining({ commentId: "comment_1" }),
      ]);
    });

    it("accepts a Reply made of files alone", async () => {
      const response = await postReply({ attachmentIds: ["attachment_1"] });

      expect(response.status).toBe(201);
      expect(reviewApiTables.comments).toEqual([
        expect.objectContaining({ body: "" }),
      ]);
      expect(reviewApiTables.attachments[0]?.commentId).toBe("comment_1");
    });

    it("accepts a Reply with files while annotations are closed", async () => {
      reviewApiTables.videos = [videoRow({ annotationsOpen: false })];

      const response = await postReply({ attachmentIds: ["attachment_1"] });

      expect(response.status).toBe(201);
    });

    it("refuses an upload of another Reviewer and stores nothing", async () => {
      reviewApiTables.attachments = [
        upload("attachment_1", { uploaderReviewerId: OTHER_REVIEWER_ID }),
      ];

      const response = await postReply({
        body: "Mine now.",
        attachmentIds: ["attachment_1"],
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        code: "invalid_request",
      });
      expect(reviewApiTables.comments).toEqual([]);
      expect(reviewApiTables.attachments[0]?.commentId).toBeNull();
    });

    it("refuses an Attachment already attached", async () => {
      reviewApiTables.attachments = [
        upload("attachment_1", { commentId: "comment_0" }),
      ];

      const response = await postReply({ attachmentIds: ["attachment_1"] });

      expect(response.status).toBe(400);
      expect(reviewApiTables.comments).toEqual([]);
    });

    it("refuses six files", async () => {
      const response = await postReply({
        attachmentIds: ["a", "b", "c", "d", "e", "f"],
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        error: "You can attach up to 5 files.",
        code: "invalid_request",
      });
    });
  });

  it("answers 429 once the Video's submit limit is spent", async () => {
    blockRateLimit();

    const response = await postReply({ body: "Hello." });

    expect(response.status).toBe(429);
    await expect(response.json()).resolves.toMatchObject({
      code: "rate_limited",
    });
    expect(reviewApiTables.comments).toEqual([]);
  });
});
