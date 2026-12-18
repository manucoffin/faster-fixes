/**
 * Contract tests for `POST /api/v1/feedback-link/:feedbackId/:secret/replies`,
 * the Reply a Reviewer posts from the Feedback page. They assert on responses
 * and on what was stored.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaDouble = {
  feedback: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  comment: { create: vi.fn() },
  attachment: { findMany: vi.fn(), updateMany: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(prismaDouble),
};

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));

const { POST } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");

const FEEDBACK_ID = "feedback_1";
const REVIEWER_ID = "reviewer_1";
const LINK_GENERATION = "generation_1";
const REPLY_AT = new Date("2026-12-15T09:30:00Z");

type Row = Record<string, unknown>;

function storedFeedback(overrides: Row = {}): Row {
  return {
    id: FEEDBACK_ID,
    videoId: null,
    origin: "widget",
    status: "resolved",
    description: "The button is hidden on mobile.",
    pageUrl: "https://client.example/pricing",
    screenshot: null,
    attachments: [],
    reviewer: {
      id: REVIEWER_ID,
      name: "Jane Client",
      isActive: true,
      linkGeneration: LINK_GENERATION,
      email: null,
      pendingEmail: null,
      emailConfirmedAt: null,
      stoppedEmailFingerprints: [],
    },
    project: {
      organizationId: "organization_1",
      domain: "client.example",
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: false,
      organization: { name: "Acme Studio" },
    },
    comments: [],
    awaitingReplySince: null,
    ...overrides,
  };
}

let stored: Row | null = null;

// The uploads of the link's Reviewer, ready and not attached yet.
let uploads: Row[] = [];

function validSecret(overrides: Partial<Record<string, string>> = {}) {
  return signFeedbackLink({
    feedbackId: FEEDBACK_ID,
    reviewerId: REVIEWER_ID,
    linkGeneration: LINK_GENERATION,
    ...overrides,
  });
}

function postReply(
  body: unknown,
  { secret = validSecret(), feedbackId = FEEDBACK_ID } = {},
) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${feedbackId}/${secret}/replies`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      },
    ),
    { params: Promise.resolve({ feedbackId, secret }) },
  );
}

function rateLimitRow(count: number) {
  return [{ count, lastRequest: BigInt(Date.now() - 1_800_000) }];
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  stored = storedFeedback();
  prismaDouble.feedback.findUnique.mockImplementation(
    async ({ where, select }: { where: Row; select: Row }) =>
      stored && stored.id === where.id
        ? Object.fromEntries(
            Object.keys(select).map((key) => [key, stored![key]]),
          )
        : null,
  );
  prismaDouble.feedback.updateMany.mockImplementation(
    async ({ where, data }: { where: Row; data: Row }) => {
      const matches =
        stored !== null &&
        stored.id === where.id &&
        Object.entries(where).every(
          ([key, value]) => key === "id" || stored![key] === value,
        );
      if (matches) Object.assign(stored!, data);
      return { count: matches ? 1 : 0 };
    },
  );
  prismaDouble.comment.create.mockResolvedValue({
    id: "comment_9",
    createdAt: REPLY_AT,
  });
  prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1));
  uploads = [
    {
      id: "attachment_1",
      organizationId: "organization_1",
      uploaderKind: "reviewer",
      uploaderReviewerId: REVIEWER_ID,
      state: "ready",
      feedbackId: null,
      commentId: null,
    },
  ];
  const matches = (row: Row, where: Row) =>
    Object.entries(where).every(([key, value]) =>
      key === "id"
        ? (value as { in: string[] }).in.includes(row.id as string)
        : row[key] === value,
    );
  prismaDouble.attachment.findMany.mockImplementation(
    async ({ where }: { where: Row }) =>
      uploads.filter((row) => matches(row, where)),
  );
  prismaDouble.attachment.updateMany.mockImplementation(
    async ({ where, data }: { where: Row; data: Row }) => {
      const taken = uploads.filter((row) => matches(row, where));
      for (const row of taken) Object.assign(row, data);
      return { count: taken.length };
    },
  );
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback-link/:feedbackId/:secret/replies", () => {
  it("stores a Reply by the link's Reviewer, whatever the Status", async () => {
    const response = await postReply({ body: "Still broken on **Chrome**." });

    expect(response.status).toBe(201);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(await response.json()).toEqual({ id: "comment_9" });
    expect(prismaDouble.comment.create).toHaveBeenCalledWith({
      data: {
        feedbackId: FEEDBACK_ID,
        visibility: "reviewer",
        body: "Still broken on **Chrome**.",
        authorKind: "reviewer",
        authorReviewerId: REVIEWER_ID,
        authorName: "Jane Client",
      },
      select: { id: true, createdAt: true },
    });
    expect(prismaDouble.feedback.update).not.toHaveBeenCalled();
    expect(stored?.status).toBe("resolved");
  });

  it("puts the Feedback in the Awaiting reply state since that Reply", async () => {
    await postReply({ body: "Still broken on **Chrome**." });

    expect(stored?.awaitingReplySince).toEqual(REPLY_AT);
  });

  it("keeps the start of an earlier unanswered Reply", async () => {
    const earlier = new Date("2026-12-14T08:00:00Z");
    const feedback = storedFeedback({ awaitingReplySince: earlier });
    stored = feedback;

    await postReply({ body: "Any news?" });

    expect(feedback.awaitingReplySince).toEqual(earlier);
  });

  it("attaches the Reviewer's uploads to the Reply", async () => {
    const response = await postReply({
      body: "Here is the export.",
      attachmentIds: ["attachment_1"],
    });

    expect(response.status).toBe(201);
    expect(uploads[0]).toMatchObject({ commentId: "comment_9" });
  });

  it("accepts a Reply made of files alone, which puts the Feedback in Awaiting reply", async () => {
    const response = await postReply({ attachmentIds: ["attachment_1"] });

    expect(response.status).toBe(201);
    expect(prismaDouble.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ body: "" }) as unknown,
      }),
    );
    expect(uploads[0]).toMatchObject({ commentId: "comment_9" });
    expect(stored?.awaitingReplySince).toEqual(REPLY_AT);
  });

  it.each([
    [
      "an upload of another uploader",
      () => {
        uploads[0]!.uploaderReviewerId = "reviewer_2";
      },
    ],
    [
      "an upload already attached",
      () => {
        uploads[0]!.commentId = "comment_1";
      },
    ],
    [
      "an upload still in progress",
      () => {
        uploads[0]!.state = "uploading";
      },
    ],
  ])("refuses %s and stores nothing", async (_case, arrange) => {
    arrange();

    const response = await postReply({
      body: "Here.",
      attachmentIds: ["attachment_1"],
    });

    expect(response.status).toBe(400);
    expect(prismaDouble.comment.create).not.toHaveBeenCalled();
  });

  it("refuses more than 5 files", async () => {
    const response = await postReply({
      body: "Here.",
      attachmentIds: ["a", "b", "c", "d", "e", "f"],
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "You can attach up to 5 files.",
      code: "invalid_request",
    });
  });

  it("ignores a visibility sent with the body: a Reviewer only writes Replies", async () => {
    await postReply({ body: "Thanks.", visibility: "internal" });

    expect(prismaDouble.comment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ visibility: "reviewer" }) as unknown,
      }),
    );
  });

  it.each([
    ["an empty body", { body: "" }, "Write a comment first."],
    ["a whitespace-only body", { body: "  \n " }, "Write a comment first."],
    [
      "a body over 10,000 characters",
      { body: "a".repeat(10_001) },
      "A comment is 10,000 characters at most.",
    ],
    ["a missing body", {}, "Write a comment first."],
    ["a body that is not JSON", "not json", "Write a comment first."],
  ])("refuses %s with a 400", async (_case, body, message) => {
    const response = await postReply(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: message,
      code: "invalid_request",
    });
    expect(prismaDouble.comment.create).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a wrong secret",
      () => postReply({ body: "Hi." }, { secret: "x".repeat(43) }),
    ],
    [
      "a link of the previous generation",
      () =>
        postReply(
          { body: "Hi." },
          { secret: validSecret({ linkGeneration: "generation_0" }) },
        ),
    ],
    [
      "a deactivated Reviewer",
      () => {
        stored = storedFeedback({
          reviewer: {
            id: REVIEWER_ID,
            name: "Jane Client",
            isActive: false,
            linkGeneration: LINK_GENERATION,
          },
        });
        return postReply({ body: "Hi." });
      },
    ],
    [
      "an imported Feedback",
      () => {
        stored = storedFeedback({ origin: "import" });
        return postReply({ body: "Hi." });
      },
    ],
  ])("gives %s the neutral 404 and stores nothing", async (_case, post) => {
    const response = await post();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "This link no longer works.",
      code: "link_not_found",
    });
    expect(prismaDouble.comment.create).not.toHaveBeenCalled();
  });

  it("answers 429 beyond 60 submissions per hour on the Feedback", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(61));

    const response = await postReply({ body: "Hello?" });

    expect(response.status).toBe(429);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("60");
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(prismaDouble.comment.create).not.toHaveBeenCalled();
  });

  it("accepts the 60th submission of the hour", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(60));

    expect((await postReply({ body: "Hello?" })).status).toBe(201);
  });
});
