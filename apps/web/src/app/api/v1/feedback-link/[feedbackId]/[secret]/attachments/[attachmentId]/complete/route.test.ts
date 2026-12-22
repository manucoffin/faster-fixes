/**
 * Contract tests for
 * `POST /api/v1/feedback-link/:feedbackId/:secret/attachments/:attachmentId/complete`,
 * the last upload step of the Feedback page. They assert on responses and on
 * what was stored.
 */

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown> & { id: string };

const attachments = new Map<string, Row>();
const storedFiles = new Map<string, Buffer>();

const prismaDouble = {
  feedback: { findUnique: vi.fn() },
  attachment: {
    findFirst: vi.fn(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(
        [...attachments.values()].find((row) =>
          Object.entries(where).every(([field, value]) => row[field] === value),
        ) ?? null,
      ),
    ),
    update: vi.fn(({ where, data }: { where: { id: string }; data: Row }) => {
      const row = attachments.get(where.id)!;
      Object.assign(row, { state: data.state });
      return Promise.resolve(row);
    }),
    delete: vi.fn(({ where }: { where: { id: string } }) => {
      attachments.delete(where.id);
      return Promise.resolve({});
    }),
  },
  $queryRaw: vi.fn(),
};

vi.mock("@workspace/db", () => ({ prisma: prismaDouble }));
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
const { signFeedbackLink } =
  await import("@/app/_domains/feedback/_helpers/feedback-link");

const FEEDBACK_ID = "feedback_1";
const REVIEWER_ID = "reviewer_1";
const LINK_GENERATION = "generation_1";
const KEY = "attachments/organization_1/attachment_1/file";
const PDF = Buffer.from("%PDF-1.7\n");

const linkedFeedback = {
  id: FEEDBACK_ID,
  videoId: null,
  origin: "widget",
  status: "in_progress",
  description: "The button is hidden on mobile.",
  pageUrl: null,
  screenshot: null,
  attachments: [],
  comments: [],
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
};

function uploading(overrides: Partial<Row> = {}): Row {
  return {
    id: "attachment_1",
    organizationId: "organization_1",
    filename: "brief.pdf",
    contentType: "application/pdf",
    size: PDF.length,
    state: "uploading",
    feedbackId: null,
    commentId: null,
    comment: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    uploaderKind: "reviewer",
    uploaderReviewerId: REVIEWER_ID,
    ...overrides,
  };
}

function complete(
  attachmentId = "attachment_1",
  secret = signFeedbackLink({
    feedbackId: FEEDBACK_ID,
    reviewerId: REVIEWER_ID,
    linkGeneration: LINK_GENERATION,
  }),
) {
  return POST(
    new NextRequest(
      `https://app.test/api/v1/feedback-link/${FEEDBACK_ID}/${secret}/attachments/${attachmentId}/complete`,
      { method: "POST" },
    ),
    {
      params: Promise.resolve({
        feedbackId: FEEDBACK_ID,
        secret,
        attachmentId,
      }),
    },
  );
}

beforeEach(() => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");
  vi.stubEnv("STORAGE_PROVIDER", "local");
  vi.stubEnv("STORAGE_BUCKET_NAME", "uploads");
  attachments.clear();
  storedFiles.clear();
  attachments.set("attachment_1", uploading());
  storedFiles.set(KEY, PDF);
  prismaDouble.feedback.findUnique.mockImplementation(
    async ({ where, select }: { where: { id: string }; select: object }) =>
      where.id === FEEDBACK_ID
        ? Object.fromEntries(
            Object.keys(select).map((key) => [
              key,
              linkedFeedback[key as keyof typeof linkedFeedback],
            ]),
          )
        : null,
  );
  prismaDouble.$queryRaw.mockResolvedValue([
    { count: 1, lastRequest: BigInt(Date.now()) },
  ]);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/v1/feedback-link/:feedbackId/:secret/attachments/:attachmentId/complete", () => {
  it("makes the Reviewer's upload ready and returns it as a chip draws it", async () => {
    const response = await complete();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "attachment_1",
      filename: "brief.pdf",
      contentType: "application/pdf",
      size: PDF.length,
      url: `https://storage.test/${KEY}?signed`,
    });
    expect(attachments.get("attachment_1")?.state).toBe("ready");
  });

  it("answers 409 while no file was sent", async () => {
    storedFiles.clear();

    expect((await complete()).status).toBe(409);
  });

  it("removes an upload whose content does not match its type", async () => {
    storedFiles.set(KEY, Buffer.from("MZ\x90\x00"));

    const response = await complete();

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "The file could not be added.",
    });
    expect(attachments.has("attachment_1")).toBe(false);
  });

  it("answers 404 for an upload of another uploader", async () => {
    attachments.set(
      "attachment_1",
      uploading({ uploaderKind: "user", uploaderReviewerId: null }),
    );

    expect((await complete()).status).toBe(404);
    expect(attachments.get("attachment_1")?.state).toBe("uploading");
  });

  it("gives a dead link the neutral 404", async () => {
    const response = await complete("attachment_1", "x".repeat(43));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "This link no longer works.",
      code: "link_not_found",
    });
    expect(attachments.get("attachment_1")?.state).toBe("uploading");
  });
});
