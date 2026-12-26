import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { fakeVideoDb, type FakeVideoDbOptions } from "./_video-test-doubles";
import {
  decryptShareLinkSecret,
  generateShareLinkSecret,
  hashShareLinkSecret,
} from "../_helpers/share-link-secret";
import { replaceVideoShareLink } from "./replace-video-share-link";

vi.stubEnv("BETTER_AUTH_SECRET", "test-auth-secret");

const original = generateShareLinkSecret();

type FakeDb = NonNullable<Parameters<typeof replaceVideoShareLink>[1]>;

function fakeDb(options?: FakeVideoDbOptions) {
  const { db, state } = fakeVideoDb(
    {
      shareTokenHash: original.hash,
      shareTokenEncrypted: original.encrypted,
    },
    options,
  );
  return { db: db as unknown as FakeDb, state };
}

const input = { videoId: "video_1", userId: "user_1" };

function secretOf(shareUrl: string) {
  return decodeURIComponent(shareUrl.split("/review/")[1] ?? "");
}

describe("replaceVideoShareLink", () => {
  it("stores a new hash the old secret no longer matches", async () => {
    const { db, state } = fakeDb();

    const { shareUrl } = await replaceVideoShareLink(input, db);
    const video = state.videos[0]!;

    expect(video.shareTokenHash).not.toBe(original.hash);
    expect(hashShareLinkSecret(original.secret)).not.toBe(video.shareTokenHash);
    expect(hashShareLinkSecret(secretOf(shareUrl))).toBe(video.shareTokenHash);
  });

  it("stores an encrypted value that decrypts to the returned link", async () => {
    const { db, state } = fakeDb();

    const { shareUrl } = await replaceVideoShareLink(input, db);
    const secret = decryptShareLinkSecret(state.videos[0]!.shareTokenEncrypted);

    expect(secret).not.toBe(original.secret);
    expect(shareUrl).toMatch(/\/review\/[^/]+$/);
    expect(secretOf(shareUrl)).toBe(secret);
  });

  it("refuses a caller who is not a Member of the organization", async () => {
    const { db, state } = fakeDb({ membership: null });

    await expect(replaceVideoShareLink(input, db)).rejects.toThrow(
      new ForbiddenError("You are not a member of this project."),
    );
    expect(state.videos[0]?.shareTokenHash).toBe(original.hash);
  });

  it("answers not found for an unknown Video", async () => {
    const { db } = fakeDb({ hasVideo: false });

    await expect(replaceVideoShareLink(input, db)).rejects.toThrow(
      new NotFoundError("Video not found."),
    );
  });
});
