import { BadRequestError, NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  fakeAttachmentDb,
  uploadedAttachment,
} from "./_attachment-test-doubles";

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

const KEY = "attachments/org_1/attachment_1/file";
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]);

function fakeDb() {
  return fakeAttachmentDb<FakeDb>({
    attachments: [
      uploadedAttachment("attachment_1", {
        filename: "mock-up.png",
        contentType: "image/png",
        size: PNG.length,
        state: "uploading",
      }),
    ],
  });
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
    expect(db.rows).toEqual([]);
  });
});
