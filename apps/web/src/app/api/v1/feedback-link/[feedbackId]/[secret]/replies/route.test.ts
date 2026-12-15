/**
 * Contract tests for `POST /api/v1/feedback-link/:feedbackId/:secret/replies`,
 * the Reply a Reviewer posts from the Feedback page. They assert on responses
 * and on what was stored.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaDouble = {
  feedback: { findUnique: vi.fn(), update: vi.fn() },
  comment: { create: vi.fn() },
  $queryRaw: vi.fn(),
};

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));

const { POST } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");

const FEEDBACK_ID = "feedback_1";
const REVIEWER_ID = "reviewer_1";
const LINK_GENERATION = "generation_1";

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
    reviewer: {
      id: REVIEWER_ID,
      name: "Jane Client",
      isActive: true,
      linkGeneration: LINK_GENERATION,
    },
    project: { organization: { name: "Acme Studio" } },
    comments: [],
    ...overrides,
  };
}

let stored: Row | null = null;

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
  prismaDouble.comment.create.mockResolvedValue({ id: "comment_9" });
  prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1));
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
      select: { id: true },
    });
    expect(prismaDouble.feedback.update).not.toHaveBeenCalled();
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
