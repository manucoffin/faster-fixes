import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getStorageObjectUploadUrl = vi.fn(({ key }: { key: string }) =>
  Promise.resolve(`https://bucket.test/${key}?signed`),
);
vi.mock("@/server/storage/objects", () => ({ getStorageObjectUploadUrl }));

const { createReviewerAttachment } =
  await import("./create-reviewer-attachment");

type FakeDb = NonNullable<Parameters<typeof createReviewerAttachment>[1]>;

function fakeDb({
  feedback = {
    reviewerId: "reviewer_1",
    project: { organizationId: "org_1" },
  } as Record<string, unknown> | null,
  storedBytes = 0,
} = {}) {
  const rows: Record<string, unknown>[] = [];
  const db = {
    rows,
    feedback: { findUnique: vi.fn().mockResolvedValue(feedback) },
    attachment: {
      create: vi.fn(({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `attachment_${rows.length + 1}`,
          feedbackId: null,
          commentId: null,
          comment: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        };
        rows.push(row);
        return Promise.resolve(row);
      }),
      groupBy: vi
        .fn()
        .mockResolvedValue([{ state: "ready", _sum: { size: storedBytes } }]),
    },
    subscription: { findFirst: vi.fn().mockResolvedValue(null) },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  Object.assign(db, {
    $transaction: (run: (tx: typeof db) => unknown) => run(db),
  });
  return db as unknown as FakeDb & { rows: Record<string, unknown>[] };
}

const declared = {
  feedbackId: "feedback_1",
  reviewerId: "reviewer_1",
  filename: "export.xlsx",
  contentType:
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  size: 24_000_000,
};

beforeEach(() => {
  getStorageObjectUploadUrl.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createReviewerAttachment", () => {
  it("reserves an Attachment uploaded by the Feedback's own Reviewer", async () => {
    const db = fakeDb();

    await expect(createReviewerAttachment(declared, db)).resolves.toEqual({
      attachmentId: "attachment_1",
      uploadUrl:
        "https://bucket.test/attachments/org_1/attachment_1/file?signed",
    });
    expect(db.rows).toEqual([
      expect.objectContaining({
        organizationId: "org_1",
        state: "uploading",
        uploaderKind: "reviewer",
        uploaderReviewerId: "reviewer_1",
      }),
    ]);
  });

  it("refuses another Reviewer", async () => {
    const db = fakeDb();

    await expect(
      createReviewerAttachment({ ...declared, reviewerId: "reviewer_2" }, db),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(db.rows).toEqual([]);
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      createReviewerAttachment(declared, fakeDb({ feedback: null })),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it.each([
    [
      "a type outside the closed list",
      { filename: "page.html", contentType: "text/html" },
      "This file type is not supported.",
    ],
    ["a file over 25 MB", { size: 25_000_001 }, "Files must be 25 MB or less."],
  ])("refuses %s with its sentence", async (_case, override, sentence) => {
    const db = fakeDb();

    const refusal = createReviewerAttachment({ ...declared, ...override }, db);

    await expect(refusal).rejects.toBeInstanceOf(BadRequestError);
    await expect(refusal).rejects.toThrow(sentence);
    expect(db.rows).toEqual([]);
  });

  it("refuses a full Attachment storage without naming the Plan", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const db = fakeDb({ storedBytes: 90_000_000 });

    const refusal = createReviewerAttachment(declared, db);

    await expect(refusal).rejects.toBeInstanceOf(ForbiddenError);
    await expect(refusal).rejects.toThrow(
      new ForbiddenError("export.xlsx could not be added."),
    );
    expect(getStorageObjectUploadUrl).not.toHaveBeenCalled();
  });
});
