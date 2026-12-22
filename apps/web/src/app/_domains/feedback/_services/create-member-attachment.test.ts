import { BadRequestError, ForbiddenError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getStorageObjectUploadUrl = vi.fn(({ key }: { key: string }) =>
  Promise.resolve(`https://bucket.test/${key}?signed`),
);
vi.mock("@/server/storage/objects", () => ({ getStorageObjectUploadUrl }));

const { createMemberAttachment } = await import("./create-member-attachment");

type FakeDb = NonNullable<Parameters<typeof createMemberAttachment>[1]>;

function fakeDb({
  membership = {
    role: "member",
    user: { name: "Alex", email: "a@x.io" },
  } as Record<string, unknown> | null,
  storedBytes = 0,
} = {}) {
  const rows: Record<string, unknown>[] = [];
  const db = {
    rows,
    feedback: {
      findUnique: vi.fn().mockResolvedValue({
        reviewerId: "reviewer_1",
        project: { organizationId: "org_1" },
      }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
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
  filename: "mock-up.png",
  contentType: "image/png",
  size: 120_000,
  userId: "user_1",
};

beforeEach(() => {
  getStorageObjectUploadUrl.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createMemberAttachment", () => {
  it("reserves an Attachment uploaded by the Member's User in the Feedback's Organization", async () => {
    const db = fakeDb();

    const created = await createMemberAttachment(declared, db);

    expect(created).toEqual({
      attachmentId: "attachment_1",
      uploadUrl:
        "https://bucket.test/attachments/org_1/attachment_1/file?signed",
    });
    expect(db.rows).toEqual([
      expect.objectContaining({
        organizationId: "org_1",
        state: "uploading",
        uploaderKind: "user",
        uploaderUserId: "user_1",
      }),
    ]);
  });

  it("refuses a User who is not a Member of the Organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(createMemberAttachment(declared, db)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.rows).toEqual([]);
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
  ])(
    "refuses %s with the inbox's sentence",
    async (_case, override, sentence) => {
      const db = fakeDb();

      const refusal = createMemberAttachment({ ...declared, ...override }, db);

      await expect(refusal).rejects.toBeInstanceOf(BadRequestError);
      await expect(refusal).rejects.toThrow(sentence);
      expect(db.rows).toEqual([]);
    },
  );

  it("refuses with the storage sentence when Attachment storage is full", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const db = fakeDb({ storedBytes: 99_950_000 });

    const refusal = createMemberAttachment(declared, db);

    await expect(refusal).rejects.toBeInstanceOf(ForbiddenError);
    await expect(refusal).rejects.toThrow(
      "Your Organization has used all of its Attachment storage. Remove Attachments or change Plan to add more.",
    );
    expect(db.rows).toEqual([]);
    expect(getStorageObjectUploadUrl).not.toHaveBeenCalled();
  });
});
