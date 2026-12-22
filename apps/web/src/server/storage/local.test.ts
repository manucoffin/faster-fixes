import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { LocalStorage } from "./local";

const BUCKET = "uploads-test";
const KEY = "feedback-recordings/feedback_1/recording.gz";

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "local-storage-"));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("LocalStorage.get", () => {
  it("returns the stored bytes", async () => {
    const storage = new LocalStorage(root);
    const body = Buffer.from("recording-bytes");
    await storage.put({
      bucket: BUCKET,
      key: KEY,
      body,
      contentType: "application/gzip",
    });

    expect(await storage.get({ bucket: BUCKET, key: KEY })).toEqual(body);
  });

  it("reports an absent object as null", async () => {
    const storage = new LocalStorage(root);

    expect(
      await storage.get({ bucket: BUCKET, key: "feedback-recordings/none.gz" }),
    ).toBeNull();
  });
});

describe("LocalStorage.head", () => {
  it.each([
    ["webm", "audio/webm"],
    ["ogg", "audio/ogg"],
    ["m4a", "audio/mp4"],
  ])("reads a .%s audio segment back as %s", async (extension, contentType) => {
    const storage = new LocalStorage(root);
    const key = `feedback-audio/project_1/segment.${extension}`;
    await storage.put({
      bucket: BUCKET,
      key,
      body: Buffer.from("audio-bytes"),
      contentType,
    });

    expect(await storage.head({ bucket: BUCKET, key })).toEqual({
      size: 11,
      contentType,
    });
  });
});

describe("LocalStorage.getStart", () => {
  it("returns at most the first bytes asked for", async () => {
    const storage = new LocalStorage(root);
    const key = "attachments/org_1/attachment_1/file";
    await storage.put({
      bucket: BUCKET,
      key,
      body: Buffer.from("0123456789"),
      contentType: "text/plain",
    });

    expect(await storage.getStart({ bucket: BUCKET, key }, 4)).toEqual(
      Buffer.from("0123"),
    );
    expect(await storage.getStart({ bucket: BUCKET, key }, 100)).toEqual(
      Buffer.from("0123456789"),
    );
  });

  it("reports an absent object as null", async () => {
    expect(
      await new LocalStorage(root).getStart(
        { bucket: BUCKET, key: "attachments/none/file" },
        4,
      ),
    ).toBeNull();
  });
});
