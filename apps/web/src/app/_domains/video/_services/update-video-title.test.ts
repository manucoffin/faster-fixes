import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { fakeVideoDb, type FakeVideoDbOptions } from "./_video-test-doubles";
import { updateVideoTitle } from "./update-video-title";

type FakeDb = NonNullable<Parameters<typeof updateVideoTitle>[1]>;

function fakeDb(options?: FakeVideoDbOptions) {
  const { db, state } = fakeVideoDb({ title: "Launch cut" }, options);
  return { db: db as unknown as FakeDb, state };
}

describe("updateVideoTitle", () => {
  it("stores the title trimmed", async () => {
    const { db, state } = fakeDb();

    await expect(
      updateVideoTitle(
        { videoId: "video_1", title: "  Final cut  ", userId: "user_1" },
        db,
      ),
    ).resolves.toEqual({ id: "video_1", title: "Final cut" });
    expect(state.videos[0]?.title).toBe("Final cut");
  });

  it("accepts a title of exactly 120 characters", async () => {
    const { db, state } = fakeDb();
    const title = "a".repeat(120);

    await updateVideoTitle({ videoId: "video_1", title, userId: "user_1" }, db);
    expect(state.videos[0]?.title).toBe(title);
  });

  it.each([
    ["an empty title", "", "Enter a title."],
    ["a blank title", "   ", "Enter a title."],
    [
      "a title over 120 characters",
      "a".repeat(121),
      "Use 120 characters or fewer.",
    ],
  ])("refuses %s", async (_, title, message) => {
    const { db, state } = fakeDb();

    await expect(
      updateVideoTitle({ videoId: "video_1", title, userId: "user_1" }, db),
    ).rejects.toThrow(new BadRequestError(message));
    expect(state.videos[0]?.title).toBe("Launch cut");
  });

  it("refuses a caller who is not a Member of the organization", async () => {
    const { db, state } = fakeDb({ membership: null });

    await expect(
      updateVideoTitle(
        { videoId: "video_1", title: "Final cut", userId: "user_2" },
        db,
      ),
    ).rejects.toThrow(
      new ForbiddenError("You are not a member of this project."),
    );
    expect(state.videos[0]?.title).toBe("Launch cut");
  });

  it("answers not found for an unknown Video", async () => {
    const { db } = fakeDb({ hasVideo: false });

    await expect(
      updateVideoTitle(
        { videoId: "video_1", title: "Final cut", userId: "user_1" },
        db,
      ),
    ).rejects.toThrow(new NotFoundError("Video not found."));
  });
});
