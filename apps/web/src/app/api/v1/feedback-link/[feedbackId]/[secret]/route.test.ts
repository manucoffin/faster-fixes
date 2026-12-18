/**
 * Contract tests for `GET /api/v1/feedback-link/:feedbackId/:secret`, the read
 * the Feedback page renders from. They assert on responses only.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  // Read-only: the double has no write, so a read that wrote would throw.
  reviewer: { findUnique: vi.fn() },
  $queryRaw: vi.fn(),
};

const storageDouble = { getSignedUrl: vi.fn() };

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
vi.mock("@/server/storage", () => ({ createStorage: () => storageDouble }));

const { GET } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");
const { withEmailConfirmation } = await import("@/app/_domains/project");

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
    // Triaged: no answer to a Reviewer may carry the team's fields.
    priority: 4,
    dueDate: new Date("2026-12-11T00:00:00.000Z"),
    labels: [{ label: { id: "label_1", name: "Bug" } }],
    reviewer: {
      id: REVIEWER_ID,
      isActive: true,
      linkGeneration: LINK_GENERATION,
      email: null,
      pendingEmail: null,
      emailConfirmedAt: null,
      stoppedEmailFingerprints: [],
    },
    project: {
      domain: "client.example",
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: false,
      organization: { name: "Acme Studio" },
    },
    attachments: [],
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
    attachments: [],
    ...overrides,
  };
}

// An Attachment row as the read selects it, `ready` unless overridden.
function storedAttachment(id: string, overrides: Row = {}): Row {
  return {
    id,
    organizationId: "organization_1",
    filename: "brief.pdf",
    contentType: "application/pdf",
    size: 120_000,
    state: "ready",
    feedbackId: null,
    commentId: null,
    comment: null,
    createdAt: new Date("2026-12-14T09:00:00Z"),
    updatedAt: new Date("2026-12-14T09:00:00Z"),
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

function readFeedbackPage(
  secret = validSecret(),
  feedbackId = FEEDBACK_ID,
  query = "",
) {
  return GET(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${feedbackId}/${secret}${query}`,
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
    async (
      { key }: { key: string },
      _expiresIn: number,
      options?: { download?: { filename: string; contentType: string } },
    ) =>
      options?.download
        ? `https://storage.example.test/${key}?download=${options.download.filename}&type=${options.download.contentType}`
        : `https://storage.example.test/${key}`,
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
      project: { domain: "client.example" },
      feedback: {
        id: FEEDBACK_ID,
        status: "in_progress",
        description: "The **button** is hidden on mobile.",
        pageUrl: "https://client.example/pricing",
        screenshotUrl: `https://storage.example.test/${SCREENSHOT_KEY}`,
        attachments: [],
      },
      replies: [],
      emailCard: {
        state: "asked",
        email: null,
        pendingEmail: null,
        addedByOrganization: false,
        sendsEmails: true,
      },
      emailConfirmation: null,
    });
  });

  it("opened from a confirmation email, names the address to confirm and confirms nothing", async () => {
    const awaiting = {
      id: REVIEWER_ID,
      pendingEmail: "jane@client.example",
      pendingEmailRequestedAt: new Date(Date.now() - 3_600_000),
    };
    prismaDouble.reviewer.findUnique.mockResolvedValue(awaiting);
    const confirm = new URL(
      withEmailConfirmation("https://app.test/p", {
        reviewerId: REVIEWER_ID,
        pendingEmail: "jane@client.example",
      }),
    ).search;

    const response = await readFeedbackPage(
      validSecret(),
      FEEDBACK_ID,
      confirm,
    );

    expect(response.status).toBe(200);
    expect(
      ((await response.json()) as { emailConfirmation: unknown })
        .emailConfirmation,
    ).toEqual({ email: "jane@client.example" });
  });

  it("answers a dead confirmation secret with `invalid` and the page as usual", async () => {
    prismaDouble.reviewer.findUnique.mockResolvedValue({
      id: REVIEWER_ID,
      pendingEmail: "jane@client.example",
      pendingEmailRequestedAt: new Date(Date.now() - 8 * 24 * 3_600_000),
    });
    const confirm = new URL(
      withEmailConfirmation("https://app.test/p", {
        reviewerId: REVIEWER_ID,
        pendingEmail: "jane@client.example",
      }),
    ).search;

    const expired = await readFeedbackPage(validSecret(), FEEDBACK_ID, confirm);
    const malformed = await readFeedbackPage(
      validSecret(),
      FEEDBACK_ID,
      "?confirm=nope",
    );

    for (const response of [expired, malformed]) {
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        emailConfirmation: "invalid",
        emailCard: { state: "asked" },
      });
    }
  });

  it("shows the Replies by email card Waiting once an address awaits confirmation", async () => {
    stored = storedFeedback({
      reviewer: {
        id: REVIEWER_ID,
        isActive: true,
        linkGeneration: LINK_GENERATION,
        email: null,
        pendingEmail: "jane@client.example",
        emailConfirmedAt: null,
        stoppedEmailFingerprints: [],
      },
    });

    const response = await readFeedbackPage();

    expect(
      ((await response.json()) as { emailCard: unknown }).emailCard,
    ).toEqual({
      state: "waiting",
      email: null,
      pendingEmail: "jane@client.example",
      addedByOrganization: false,
      sendsEmails: true,
    });
  });

  it("says the Project sends no email when both of its switches are off", async () => {
    stored = storedFeedback({
      project: {
        domain: "client.example",
        notifyReviewerOnReply: false,
        notifyReviewerOnResolved: false,
        organization: { name: "Acme Studio" },
      },
    });

    const response = await readFeedbackPage();

    expect(
      ((await response.json()) as { emailCard: unknown }).emailCard,
    ).toMatchObject({
      state: "asked",
      sendsEmails: false,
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
        attachments: [],
      },
      {
        id: "comment_3",
        body: "Fixed in the last deploy.",
        createdAt: "2026-12-14T10:00:00.000Z",
        author: { kind: "team", name: "Acme Studio" },
        attachments: [],
      },
      {
        id: "comment_4",
        body: "Thanks, I'll check.",
        createdAt: "2026-12-14T10:00:00.000Z",
        author: { kind: "team", name: "Sam Lee" },
        attachments: [],
      },
      {
        id: "comment_5",
        body: "Chrome on Android.",
        createdAt: "2026-12-14T10:00:00.000Z",
        author: { kind: "reviewer", name: "Jane Client" },
        attachments: [],
      },
    ]);
    expect(JSON.stringify(body)).not.toContain("CI bot");
    expect(JSON.stringify(body)).not.toContain("Safari");
  });

  it("shows the Attachments of the Feedback and of each Reply, each a forced download", async () => {
    stored = storedFeedback({
      attachments: [
        storedAttachment("attachment_1", {
          feedbackId: FEEDBACK_ID,
          filename: "logo.png",
          contentType: "image/png",
          size: 48_000,
        }),
      ],
      comments: [
        storedComment({
          id: "comment_1",
          body: "Here is the export.",
          authorKind: "user",
          authorName: "Alex Martin",
          authorUser: { name: "Alex M." },
          attachments: [
            storedAttachment("attachment_2", {
              commentId: "comment_1",
              filename: "export.csv",
              contentType: "text/csv",
              size: 2_400,
            }),
          ],
        }),
      ],
    });

    const body = (await (await readFeedbackPage()).json()) as {
      feedback: { attachments: unknown[] };
      replies: { attachments: unknown[] }[];
    };

    expect(body.feedback.attachments).toEqual([
      {
        id: "attachment_1",
        filename: "logo.png",
        contentType: "image/png",
        size: 48_000,
        url: "https://storage.example.test/attachments/organization_1/attachment_1/file?download=logo.png&type=image/png",
      },
    ]);
    expect(body.replies[0]?.attachments).toEqual([
      {
        id: "attachment_2",
        filename: "export.csv",
        contentType: "text/csv",
        size: 2_400,
        url: "https://storage.example.test/attachments/organization_1/attachment_2/file?download=export.csv&type=text/csv",
      },
    ]);
  });

  it("never carries the Attachments of an Internal note", async () => {
    stored = storedFeedback({
      comments: [
        storedComment({
          id: "comment_note",
          visibility: "internal",
          body: "Log for the team.",
          authorKind: "user",
          authorUser: { name: "Alex M." },
          attachments: [
            storedAttachment("attachment_internal", {
              commentId: "comment_note",
              filename: "server-trace.log",
              contentType: "text/plain",
            }),
          ],
        }),
      ],
    });

    const response = await readFeedbackPage();

    const text = await response.text();
    expect(text).not.toContain("attachment_internal");
    expect(text).not.toContain("server-trace.log");
    expect(storageDouble.getSignedUrl).not.toHaveBeenCalledWith(
      expect.objectContaining({
        key: "attachments/organization_1/attachment_internal/file",
      }),
      expect.anything(),
      expect.anything(),
    );
  });

  it("shows a Reply made of Attachments alone with its empty body", async () => {
    stored = storedFeedback({
      comments: [
        storedComment({
          id: "comment_1",
          body: "",
          authorKind: "user",
          authorUser: { name: "Alex M." },
          attachments: [storedAttachment("attachment_1")],
        }),
      ],
    });

    const body = (await (await readFeedbackPage()).json()) as {
      replies: { body: string; attachments: { id: string }[] }[];
    };

    expect(body.replies).toEqual([
      expect.objectContaining({
        body: "",
        attachments: [expect.objectContaining({ id: "attachment_1" })],
      }),
    ]);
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
