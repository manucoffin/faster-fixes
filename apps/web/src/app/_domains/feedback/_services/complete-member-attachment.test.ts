import { BadRequestError, NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storedFiles = new Map<string, Buffer>();
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectStart: ({ key }: { key: string }, length: number) =>
    Promise.resolve(storedFiles.get(key)?.subarray(0, length) ?? null),
  deleteStorageObject: ({ key }: { key: string }) => {
    storedFiles.delete(key);
    return Promise.resolve();
  },
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}?signed`),
}));
vi.stubEnv("STORAGE_PROVIDER", "local");
vi.stubEnv("STORAGE_BUCKET_NAME", "uploads");

const { completeMemberAttachment } =
  await import("./complete-member-attachment");

type FakeDb = NonNullable<Parameters<typeof completeMemberAttachment>[1]>;
type Row = Record<string, unknown> & { id: string };

const KEY = "attachments/org_1/attachment_1/file";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);

function fakeDb() {
  const table = new Map<string, Row>([
    [
      "attachment_1",
      {
        id: "attachment_1",
        organizationId: "org_1",
        filename: "mock-up.png",
        contentType: "image/png",
        size: PNG.length,
        state: "uploading",
        feedbackId: null,
        commentId: null,
        comment: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        uploaderKind: "user",
        uploaderUserId: "user_1",
      },
    ],
  ]);
  const db = {
    table,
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
          data: { state: string };
        }) => {
          const row = table.get(where.id)!;
          row.state = data.state;
          return Promise.resolve(row);
        },
      ),
    },
  };
  return db as unknown as FakeDb & { table: Map<string, Row> };
}

beforeEach(() => {
  storedFiles.clear();
});

describe("completeMemberAttachment", () => {
  it("answers the uploaded file as a chip draws it, with a signed download", async () => {
    storedFiles.set(KEY, PNG);

    const attachment = await completeMemberAttachment(
      { attachmentId: "attachment_1", userId: "user_1" },
      fakeDb(),
    );

    expect(attachment).toEqual({
      id: "attachment_1",
      filename: "mock-up.png",
      contentType: "image/png",
      size: PNG.length,
      url: `https://storage.test/${KEY}?signed`,
    });
  });

  it("does not exist for another Member", async () => {
    storedFiles.set(KEY, PNG);

    await expect(
      completeMemberAttachment(
        { attachmentId: "attachment_1", userId: "user_2" },
        fakeDb(),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses content that does not match its type, and removes the Attachment", async () => {
    storedFiles.set(KEY, Buffer.from("MZ not a picture"));
    const db = fakeDb();

    const refusal = completeMemberAttachment(
      { attachmentId: "attachment_1", userId: "user_1" },
      db,
    );

    await expect(refusal).rejects.toBeInstanceOf(BadRequestError);
    await expect(refusal).rejects.toThrow("The file does not match its type.");
    expect(db.table.size).toBe(0);
  });
});
