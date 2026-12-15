/**
 * Contract tests for `GET /api/v1/feedback-link/:feedbackId/:secret`, the read
 * the Feedback page renders from. They assert on responses only.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  $queryRaw: vi.fn(),
};

const storageDouble = { getSignedUrl: vi.fn() };

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
vi.mock("@/server/storage", () => ({ createStorage: () => storageDouble }));

const { GET } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");

const FEEDBACK_ID = "feedback_1";
const REVIEWER_ID = "reviewer_1";
const LINK_GENERATION = "generation_1";
const SCREENSHOT_KEY = "feedback-screenshots/project_1/shot.jpg";

type Row = Record<string, unknown>;

// Every column the handler could select, internal ones included, so a leak
// would show in the body.
function storedFeedback(overrides: Row = {}): Row {
  return {
    id: FEEDBACK_ID,
    videoId: null,
    origin: "widget",
    status: "in_progress",
    description: "The **button** is hidden on mobile.",
    pageUrl: "https://client.example/pricing",
    screenshot: { key: SCREENSHOT_KEY },
    customMetadata: { plan: "pro" },
    diagnosticTrail: { console: [] },
    assigneeId: "member_1",
    reviewer: {
      id: REVIEWER_ID,
      isActive: true,
      linkGeneration: LINK_GENERATION,
    },
    project: { organization: { name: "Acme Studio" } },
    comments: [],
    ...overrides,
  };
}

function storedComment(overrides: Row = {}): Row {
  return {
    id: "comment_1",
    visibility: "reviewer",
    body: "",
    createdAt: new Date("2026-12-14T10:00:00Z"),
    authorKind: "user",
    authorName: "",
    authorUser: null,
    authorReviewer: null,
    authorToken: null,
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

function readFeedbackPage(secret = validSecret(), feedbackId = FEEDBACK_ID) {
  return GET(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${feedbackId}/${secret}`,
    ),
    { params: Promise.resolve({ feedbackId, secret }) },
  );
}

function rateLimitRow(count: number) {
  return [{ count, lastRequest: BigInt(Date.now() - 1_800_000) }];
}

const neutralAnswer = {
  error: "This link no longer works.",
  code: "link_not_found",
};

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  vi.stubEnv("STORAGE_BUCKET_NAME", "assets");
  stored = storedFeedback();
  prismaDouble.feedback.findUnique.mockImplementation(
    async ({ where, select }: { where: Row; select: Row }) =>
      stored && stored.id === where.id
        ? Object.fromEntries(
            Object.keys(select).map((key) => [key, stored![key]]),
          )
        : null,
  );
  prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1));
  storageDouble.getSignedUrl.mockImplementation(
    async ({ key }: { key: string }) => `https://storage.example.test/${key}`,
  );
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("GET /api/v1/feedback-link/:feedbackId/:secret", () => {
  it("opens a live link with what the Feedback page shows and nothing else", async () => {
    const response = await readFeedbackPage();

    expect(response.status).toBe(200);
    expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(response.headers.get("X-Robots-Tag")).toContain("noindex");
    expect(await response.json()).toEqual({
      organization: { name: "Acme Studio" },
      feedback: {
        id: FEEDBACK_ID,
        status: "in_progress",
        description: "The **button** is hidden on mobile.",
        pageUrl: "https://client.example/pricing",
        screenshotUrl: `https://storage.example.test/${SCREENSHOT_KEY}`,
      },
      replies: [],
    });
  });

  it("shows the Replies oldest first, signed for the Reviewer, and never an Internal note", async () => {
    stored = storedFeedback({
      comments: [
        storedComment({
          id: "comment_1",
          body: "Which browser was it?",
          authorKind: "user",
          authorName: "Alex Martin",
          authorUser: { name: "Alex M." },
        }),
        storedComment({
          id: "comment_2",
          visibility: "internal",
          body: "Probably the Safari bug again.",
          authorKind: "user",
          authorName: "Alex Martin",
          authorUser: { name: "Alex M." },
        }),
        storedComment({
          id: "comment_3",
          body: "Fixed in the last deploy.",
          authorKind: "api",
          authorName: "CI bot",
          authorToken: { name: "CI bot" },
        }),
        storedComment({
          id: "comment_4",
          body: "Thanks, I'll check.",
          authorKind: "user",
          authorName: "Sam Lee",
          authorUser: null,
        }),
        storedComment({
          id: "comment_5",
          body: "Chrome on Android.",
          authorKind: "reviewer",
          authorName: "Jane",
          authorReviewer: { name: "Jane Client" },
        }),
      ],
    });

    const body = (await (await readFeedbackPage()).json()) as {
      replies: unknown[];
    };

    expect(body.replies).toEqual([
      {
        id: "comment_1",
        body: "Which browser was it?",
        createdAt: "2026-12-14T10:00:00.000Z",
        author: { kind: "team", name: "Alex M." },
      },
      {
        id: "comment_3",
        body: "Fixed in the last deploy.",
        createdAt: "2026-12-14T10:00:00.000Z",
        author: { kind: "team", name: "Acme Studio" },
      },
      {
        id: "comment_4",
        body: "Thanks, I'll check.",
        createdAt: "2026-12-14T10:00:00.000Z",
        author: { kind: "team", name: "Sam Lee" },
      },
      {
        id: "comment_5",
        body: "Chrome on Android.",
        createdAt: "2026-12-14T10:00:00.000Z",
        author: { kind: "reviewer", name: "Jane Client" },
      },
    ]);
    expect(JSON.stringify(body)).not.toContain("CI bot");
    expect(JSON.stringify(body)).not.toContain("Safari");
  });

  it("answers a Feedback with no Screenshot with a null URL", async () => {
    stored = storedFeedback({ screenshot: null });

    const body = (await (await readFeedbackPage()).json()) as {
      feedback: { screenshotUrl: string | null };
    };

    expect(body.feedback.screenshotUrl).toBeNull();
  });

  it.each([
    [
      "an unknown Feedback",
      () => readFeedbackPage(validSecret(), "feedback_9"),
    ],
    ["a wrong secret", () => readFeedbackPage("x".repeat(43))],
    ["a malformed secret", () => readFeedbackPage("not-a-secret")],
    [
      "a link of the previous generation",
      () => readFeedbackPage(validSecret({ linkGeneration: "generation_0" })),
    ],
    [
      "a link of another Reviewer",
      () => readFeedbackPage(validSecret({ reviewerId: "reviewer_2" })),
    ],
    [
      "a deactivated Reviewer",
      () => {
        stored = storedFeedback({
          reviewer: {
            id: REVIEWER_ID,
            isActive: false,
            linkGeneration: LINK_GENERATION,
          },
        });
        return readFeedbackPage();
      },
    ],
    [
      "a Feedback about a Video",
      () => {
        stored = storedFeedback({ videoId: "video_1", origin: "video" });
        return readFeedbackPage();
      },
    ],
    [
      "an imported Feedback",
      () => {
        stored = storedFeedback({ origin: "import" });
        return readFeedbackPage();
      },
    ],
  ])("gives %s the same neutral 404", async (_, read) => {
    const response = await read();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(neutralAnswer);
  });

  it("opens again once a deactivated Reviewer is restored", async () => {
    stored = storedFeedback({
      reviewer: {
        id: REVIEWER_ID,
        isActive: false,
        linkGeneration: LINK_GENERATION,
      },
    });
    expect((await readFeedbackPage()).status).toBe(404);

    stored = storedFeedback();
    expect((await readFeedbackPage()).status).toBe(200);
  });

  it("answers 429 beyond 1,000 reads per hour on the Feedback", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(1001));

    const response = await readFeedbackPage();

    expect(response.status).toBe(429);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("1000");
    expect(response.headers.get("Retry-After")).toBe("1800");
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
  });
});
