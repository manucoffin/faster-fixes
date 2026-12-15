import { BadRequestError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The storage double: the files stored, by key.
const storedFiles = new Map<string, Buffer>();
const putStorageObject = vi.fn(
  ({ key, body }: { key: string; body: Buffer }) => {
    storedFiles.set(key, body);
    return Promise.resolve();
  },
);
const deleteStorageObject = vi.fn(({ key }: { key: string }) => {
  storedFiles.delete(key);
  return Promise.resolve();
});
vi.mock("@/server/storage/objects", () => ({
  putStorageObject,
  deleteStorageObject,
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?signed`),
}));
vi.stubEnv("STORAGE_PROVIDER", "local");
vi.stubEnv("STORAGE_BUCKET_NAME", "uploads");

const { createReceivedAttachment } =
  await import("./create-received-attachment");

type FakeDb = NonNullable<Parameters<typeof createReceivedAttachment>[1]>;

const NOW = new Date("2026-12-15T10:00:00.000Z");
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2]);
const REVIEWER = { kind: "reviewer", reviewerId: "reviewer_1" } as const;

// Applies the writes in memory, so a case asserts the rows it ends up holding.
function fakeDb() {
  const rows = new Map<string, Record<string, unknown>>();
  const assets: Record<string, unknown>[] = [];
  const db = {
    rows,
    assets,
    attachment: {
      create: vi.fn(({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `attachment_${rows.size + 1}`,
          feedbackId: null,
          commentId: null,
          comment: null,
          createdAt: NOW,
          updatedAt: NOW,
          ...data,
        };
        rows.set(row.id, row);
        return Promise.resolve(row);
      }),
      update: vi.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: { state: string; asset: { create: Record<string, unknown> } };
        }) => {
          const row = rows.get(where.id)!;
          assets.push(data.asset.create);
          row.state = data.state;
          return Promise.resolve(row);
        },
      ),
      delete: vi.fn(({ where }: { where: { id: string } }) => {
        rows.delete(where.id);
        return Promise.resolve();
      }),
      groupBy: vi.fn().mockResolvedValue([]),
    },
    subscription: { findFirst: vi.fn().mockResolvedValue(null) },
    $queryRaw: vi.fn().mockResolvedValue([]),
  };
  Object.assign(db, {
    $transaction: (run: (tx: typeof db) => unknown) => run(db),
  });
  return db as unknown as FakeDb & typeof db;
}

const received = {
  organizationId: "org_1",
  filename: "logo.png",
  contentType: "image/png",
  body: PNG,
  maxSize: 4_000_000,
  uploader: REVIEWER,
  urlExpiresIn: 3600,
};

beforeEach(() => {
  storedFiles.clear();
  putStorageObject.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv("STORAGE_PROVIDER", "local");
  vi.stubEnv("STORAGE_BUCKET_NAME", "uploads");
});

describe("createReceivedAttachment", () => {
  it("stores the file as a ready Attachment of its Reviewer, with a signed read", async () => {
    const db = fakeDb();

    const created = await createReceivedAttachment(received, db);

    expect(created).toEqual({
      storageFull: false,
      attachment: expect.objectContaining({
        id: "attachment_1",
        filename: "logo.png",
        contentType: "image/png",
        size: PNG.length,
        state: "ready",
        feedbackId: null,
        commentId: null,
        url: "https://storage.test/attachments/org_1/attachment_1/file?signed",
      }),
    });
    expect(storedFiles.get("attachments/org_1/attachment_1/file")).toEqual(PNG);
    expect(db.rows.get("attachment_1")).toEqual(
      expect.objectContaining({
        state: "ready",
        uploaderKind: "reviewer",
        uploaderReviewerId: "reviewer_1",
      }),
    );
    expect(db.assets).toEqual([
      expect.objectContaining({
        key: "attachments/org_1/attachment_1/file",
        mimeType: "image/png",
        size: BigInt(PNG.length),
      }),
    ]);
  });

  it.each([
    [
      "a type outside the closed list",
      { contentType: "image/svg+xml", filename: "logo.svg" },
    ],
    ["a file above the cap", { maxSize: PNG.length - 1 }],
    [
      "content that does not match its type",
      { contentType: "image/jpeg", filename: "logo.jpg" },
    ],
  ])("refuses %s and stores nothing", async (_case, override) => {
    const db = fakeDb();

    await expect(
      createReceivedAttachment({ ...received, ...override }, db),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(db.rows.size).toBe(0);
    expect(storedFiles.size).toBe(0);
  });

  it("stores nothing when Attachment storage has no room", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    const db = fakeDb();
    vi.mocked(db.attachment.groupBy).mockResolvedValue([
      { state: "ready", _sum: { size: 100_000_000 } },
    ] as never);

    const created = await createReceivedAttachment(received, db);

    expect(created).toEqual({ storageFull: true });
    expect(db.rows.size).toBe(0);
    expect(storedFiles.size).toBe(0);
  });

  it("leaves no Attachment behind when storage fails", async () => {
    const db = fakeDb();
    putStorageObject.mockRejectedValueOnce(new Error("storage down"));

    await expect(createReceivedAttachment(received, db)).rejects.toThrow(
      "storage down",
    );
    expect(db.rows.size).toBe(0);
  });
});
