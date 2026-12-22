import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The storage double: the files an upload URL received, by key.
const storedFiles = new Map<string, Buffer>();
const getStorageObjectStart = vi.fn(
  ({ key }: { key: string }, length: number) =>
    Promise.resolve(storedFiles.get(key)?.subarray(0, length) ?? null),
);
const deleteStorageObject = vi.fn(({ key }: { key: string }) => {
  storedFiles.delete(key);
  return Promise.resolve();
});
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectStart,
  deleteStorageObject,
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?signed`),
}));
vi.stubEnv("STORAGE_PROVIDER", "local");
vi.stubEnv("STORAGE_BUCKET_NAME", "uploads");

const { completeAttachment } = await import("./complete-attachment");

type FakeDb = NonNullable<Parameters<typeof completeAttachment>[1]>;

const KEY = "attachments/org_1/attachment_1/file";
const PDF = Buffer.from("%PDF-1.7\nrest of the file");
const TOKEN = { kind: "api", apiTokenId: "token_1" } as const;

type Row = Record<string, unknown> & { id: string };

function attachmentRow(overrides: Partial<Row> = {}): Row {
  return {
    id: "attachment_1",
    organizationId: "org_1",
    filename: "brief.pdf",
    contentType: "application/pdf",
    size: PDF.length,
    state: "uploading",
    feedbackId: null,
    commentId: null,
    comment: null,
    createdAt: new Date("2026-12-15T10:00:00.000Z"),
    updatedAt: new Date("2026-12-15T10:00:00.000Z"),
    uploaderKind: "api",
    uploaderTokenId: "token_1",
    uploaderUserId: null,
    uploaderReviewerId: null,
    ...overrides,
  };
}

// Applies the writes in memory, so a case asserts the rows it ends up holding.
function fakeDb(rows: Row[] = [attachmentRow()]) {
  const table = new Map(rows.map((row) => [row.id, { ...row }]));
  const assets: Record<string, unknown>[] = [];
  const db = {
    table,
    assets,
    attachment: {
      findFirst: vi.fn(({ where }: { where: Record<string, unknown> }) =>
        Promise.resolve(
          [...table.values()].find((row) =>
            Object.entries(where).every(
              ([field, value]) => row[field] === value,
            ),
          ) ?? null,
        ),
      ),
      delete: vi.fn(({ where }: { where: { id: string } }) => {
        table.delete(where.id);
        return Promise.resolve();
      }),
      update: vi.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: { state: string; asset: { create: Record<string, unknown> } };
        }) => {
          const row = table.get(where.id)!;
          assets.push(data.asset.create);
          row.state = data.state;
          return Promise.resolve(row);
        },
      ),
    },
  };
  return db as unknown as FakeDb & {
    table: Map<string, Row>;
    assets: Record<string, unknown>[];
  };
}

beforeEach(() => {
  storedFiles.clear();
  vi.clearAllMocks();
});

describe("completeAttachment", () => {
  it("records the stored file as the Asset and answers the Attachment, now ready", async () => {
    storedFiles.set(KEY, PDF);
    const db = fakeDb();

    const attachment = await completeAttachment(
      { attachmentId: "attachment_1", uploader: TOKEN, urlExpiresIn: 300 },
      db,
    );

    expect(attachment).toEqual(
      expect.objectContaining({ id: "attachment_1", state: "ready" }),
    );
    expect(db.assets).toEqual([
      expect.objectContaining({
        key: KEY,
        filename: "brief.pdf",
        mimeType: "application/pdf",
        size: BigInt(PDF.length),
        bucket: "uploads",
        provider: "local",
      }),
    ]);
  });

  it("answers the same when called again on a ready Attachment", async () => {
    storedFiles.set(KEY, PDF);
    const db = fakeDb();
    await completeAttachment(
      { attachmentId: "attachment_1", uploader: TOKEN, urlExpiresIn: 300 },
      db,
    );

    const again = await completeAttachment(
      { attachmentId: "attachment_1", uploader: TOKEN, urlExpiresIn: 300 },
      db,
    );

    expect(again.state).toBe("ready");
    expect(db.assets).toHaveLength(1);
  });

  it("refuses with a conflict when no file was sent, and keeps the reservation", async () => {
    const db = fakeDb();

    await expect(
      completeAttachment(
        { attachmentId: "attachment_1", uploader: TOKEN, urlExpiresIn: 300 },
        db,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(db.table.get("attachment_1")?.state).toBe("uploading");
  });

  it("deletes the file and the Attachment when the content does not match the declared type", async () => {
    storedFiles.set(KEY, Buffer.from("MZ\x90\x00 a renamed executable"));
    const db = fakeDb();

    await expect(
      completeAttachment(
        { attachmentId: "attachment_1", uploader: TOKEN, urlExpiresIn: 300 },
        db,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(storedFiles.has(KEY)).toBe(false);
    expect(db.table.size).toBe(0);
    await expect(
      completeAttachment(
        { attachmentId: "attachment_1", uploader: TOKEN, urlExpiresIn: 300 },
        db,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("still deletes the Attachment when storage fails to delete the file", async () => {
    storedFiles.set(KEY, Buffer.from("not a pdf"));
    deleteStorageObject.mockRejectedValueOnce(new Error("storage down"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const db = fakeDb();

    await expect(
      completeAttachment(
        { attachmentId: "attachment_1", uploader: TOKEN, urlExpiresIn: 300 },
        db,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(db.table.size).toBe(0);
    consoleError.mockRestore();
  });

  it.each([
    ["another token", { kind: "api", apiTokenId: "token_2" }],
    ["a Member", { kind: "user", userId: "user_1" }],
    ["a Reviewer", { kind: "reviewer", reviewerId: "reviewer_1" }],
  ] as const)("hides the Attachment from %s", async (_case, uploader) => {
    storedFiles.set(KEY, PDF);
    const db = fakeDb();

    await expect(
      completeAttachment(
        { attachmentId: "attachment_1", uploader, urlExpiresIn: 300 },
        db,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(db.table.get("attachment_1")?.state).toBe("uploading");
  });
});
