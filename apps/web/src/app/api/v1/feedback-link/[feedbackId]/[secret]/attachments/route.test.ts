/**
 * Contract tests for `POST /api/v1/feedback-link/:feedbackId/:secret/attachments`,
 * the first upload step of the Feedback page. They assert on responses and on
 * what was reserved.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;

const reserved: Row[] = [];
let storedBytes = 0;

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  attachment: {
    create: vi.fn(({ data }: { data: Row }) => {
      const row = {
        id: `attachment_${reserved.length + 1}`,
        feedbackId: null,
        commentId: null,
        comment: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      };
      reserved.push(row);
      return Promise.resolve(row);
    }),
    groupBy: vi.fn(() =>
      Promise.resolve([{ state: "ready", _sum: { size: storedBytes } }]),
    ),
  },
  subscription: { findFirst: vi.fn().mockResolvedValue(null) },
  $queryRaw: vi.fn(),
  $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(prismaDouble),
};

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}`),
  getStorageObjectUploadUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?upload`),
}));

const { POST } = await import("./route");
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");

const FEEDBACK_ID = "feedback_1";
const REVIEWER_ID = "reviewer_1";
const LINK_GENERATION = "generation_1";

let stored: Row | null = null;

function storedFeedback(overrides: Row = {}): Row {
  return {
    id: FEEDBACK_ID,
    videoId: null,
    origin: "widget",
    status: "in_progress",
    description: "The button is hidden on mobile.",
    pageUrl: "https://client.example/pricing",
    screenshot: null,
    attachments: [],
    comments: [],
    reviewerId: REVIEWER_ID,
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
      organizationId: "organization_1",
      domain: "client.example",
      notifyReviewerOnReply: true,
      notifyReviewerOnResolved: false,
      organization: { name: "Acme Studio" },
    },
    ...overrides,
  };
}

function validSecret(overrides: Partial<Record<string, string>> = {}) {
  return signFeedbackLink({
    feedbackId: FEEDBACK_ID,
    reviewerId: REVIEWER_ID,
    linkGeneration: LINK_GENERATION,
    ...overrides,
  });
}

const brief = {
  filename: "brief.pdf",
  contentType: "application/pdf",
  size: 2_000_000,
};

function reserve(body: unknown = brief, { secret = validSecret() } = {}) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${FEEDBACK_ID}/${secret}/attachments`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    ),
    { params: Promise.resolve({ feedbackId: FEEDBACK_ID, secret }) },
  );
}

function rateLimitRow(count: number) {
  return [{ count, lastRequest: BigInt(Date.now() - 1_800_000) }];
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  reserved.length = 0;
  storedBytes = 0;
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
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback-link/:feedbackId/:secret/attachments", () => {
  it("reserves an Attachment uploaded by the link's Reviewer and returns its upload URL", async () => {
    const response = await reserve();

    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({
      attachmentId: "attachment_1",
      uploadUrl:
        "https://storage.test/attachments/organization_1/attachment_1/file?upload",
    });
    expect(reserved).toEqual([
      expect.objectContaining({
        organizationId: "organization_1",
        filename: "brief.pdf",
        state: "uploading",
        uploaderKind: "reviewer",
        uploaderReviewerId: REVIEWER_ID,
      }),
    ]);
  });

  it("takes a file up to 25 MB", async () => {
    const response = await reserve({ ...brief, size: 25_000_000 });

    expect(response.status).toBe(201);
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
    expect(await response.json()).toMatchObject({ error: sentence });
    expect(reserved).toEqual([]);
  });

  it("refuses a full Attachment storage with the neutral sentence", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    storedBytes = 99_000_000;

    const response = await reserve();

    expect(response.status).toBe(403);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe("brief.pdf could not be added.");
    expect(body.error).not.toMatch(/plan|organization/i);
    expect(reserved).toEqual([]);
  });

  it.each([
    ["a wrong secret", () => reserve(brief, { secret: "x".repeat(43) })],
    [
      "a link of the previous generation",
      () =>
        reserve(brief, {
          secret: validSecret({ linkGeneration: "generation_0" }),
        }),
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
        return reserve();
      },
    ],
    [
      "a deleted Feedback",
      () => {
        stored = null;
        return reserve();
      },
    ],
  ])("gives %s the neutral 404 and reserves nothing", async (_case, call) => {
    const response = await call();

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "This link no longer works.",
      code: "link_not_found",
    });
    expect(reserved).toEqual([]);
  });

  it("accepts the 30th upload of the hour on the Feedback", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(30));

    expect((await reserve()).status).toBe(201);
  });

  it("answers 429 to the 31st upload of the hour on the Feedback", async () => {
    prismaDouble.$queryRaw.mockResolvedValue(rateLimitRow(31));

    const response = await reserve();

    expect(response.status).toBe(429);
    expect(response.headers.get("X-RateLimit-Limit")).toBe("30");
    expect(await response.json()).toMatchObject({ code: "rate_limited" });
    expect(reserved).toEqual([]);
  });
});
