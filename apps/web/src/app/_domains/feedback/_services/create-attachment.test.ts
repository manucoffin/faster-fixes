import { BadRequestError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getStorageObjectUploadUrl = vi.fn(
  ({ key }: { key: string }, upload: { contentType: string; size: number }) =>
    Promise.resolve(
      `https://bucket.test/${key}?type=${upload.contentType}&size=${upload.size}`,
    ),
);
vi.mock("@/server/storage/objects", () => ({ getStorageObjectUploadUrl }));

const { createAttachment } = await import("./create-attachment");

type FakeDb = NonNullable<Parameters<typeof createAttachment>[1]>;

const NOW = new Date("2026-12-15T10:00:00.000Z");

function fakeDb() {
  const rows: Record<string, unknown>[] = [];
  const db = {
    rows,
    attachment: {
      create: vi.fn(({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `attachment_${rows.length + 1}`,
          feedbackId: null,
          commentId: null,
          comment: null,
          createdAt: NOW,
          updatedAt: NOW,
          ...data,
        };
        rows.push(row);
        return Promise.resolve(row);
      }),
      groupBy: vi.fn().mockResolvedValue([]),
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
  organizationId: "org_1",
  filename: "brief.pdf",
  contentType: "application/pdf",
  size: 120_000,
  uploader: { kind: "api", apiTokenId: "token_1" } as const,
};

beforeEach(() => {
  getStorageObjectUploadUrl.mockClear();
});

describe("createAttachment", () => {
  it("reserves an uploading Attachment by its uploader and signs a URL for exactly the declared file for 15 minutes", async () => {
    const db = fakeDb();

    const created = await createAttachment(declared, db, NOW);

    expect(db.rows).toEqual([
      expect.objectContaining({
        organizationId: "org_1",
        filename: "brief.pdf",
        contentType: "application/pdf",
        size: 120_000,
        state: "uploading",
        uploaderKind: "api",
        uploaderTokenId: "token_1",
        uploaderUserId: null,
        uploaderReviewerId: null,
      }),
    ]);
    expect(created.attachment).toEqual(
      expect.objectContaining({
        id: "attachment_1",
        state: "uploading",
        feedbackId: null,
        commentId: null,
      }),
    );
    expect(created.uploadUrl).toBe(
      "https://bucket.test/attachments/org_1/attachment_1/file?type=application/pdf&size=120000",
    );
    expect(getStorageObjectUploadUrl).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      900,
    );
    expect(created.uploadUrlExpiresAt).toEqual(
      new Date("2026-12-15T10:15:00.000Z"),
    );
  });

  it("records a Member and a Reviewer as the uploader", async () => {
    const db = fakeDb();

    await createAttachment(
      { ...declared, uploader: { kind: "user", userId: "user_1" } },
      db,
    );
    await createAttachment(
      { ...declared, uploader: { kind: "reviewer", reviewerId: "reviewer_1" } },
      db,
    );

    expect(db.rows).toEqual([
      expect.objectContaining({
        uploaderKind: "user",
        uploaderUserId: "user_1",
      }),
      expect.objectContaining({
        uploaderKind: "reviewer",
        uploaderReviewerId: "reviewer_1",
      }),
    ]);
  });

  it("reserves nothing and signs no URL when Attachment storage has no room", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const db = fakeDb();
    vi.mocked(db.attachment.groupBy).mockResolvedValue([
      { state: "ready", _sum: { size: 99_950_000 } },
    ] as never);

    const created = await createAttachment(declared, db);

    expect(created).toEqual({
      storageFull: true,
      limit: 100_000_000,
      current: 99_950_000,
    });
    expect(db.rows).toEqual([]);
    expect(getStorageObjectUploadUrl).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it.each([
    [
      "a type outside the closed list",
      { contentType: "image/svg+xml", filename: "a.svg" },
    ],
    ["an extension the type does not accept", { filename: "brief.exe" }],
    ["a size above 25,000,000 bytes", { size: 25_000_001 }],
    ["a size of zero", { size: 0 }],
  ])("refuses %s and reserves nothing", async (_case, override) => {
    const db = fakeDb();

    await expect(
      createAttachment({ ...declared, ...override }, db),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(db.rows).toEqual([]);
    expect(getStorageObjectUploadUrl).not.toHaveBeenCalled();
  });
});
