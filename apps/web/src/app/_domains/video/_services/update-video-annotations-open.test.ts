import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { fakeVideoDb, type FakeVideoDbOptions } from "./_video-test-doubles";
import { updateVideoAnnotationsOpen } from "./update-video-annotations-open";

type FakeDb = NonNullable<Parameters<typeof updateVideoAnnotationsOpen>[1]>;

function fakeDb(options?: FakeVideoDbOptions) {
  const { db, state } = fakeVideoDb({ annotationsOpen: true }, options);
  return { db: db as unknown as FakeDb, state };
}

describe("updateVideoAnnotationsOpen", () => {
  it("closes and reopens annotations", async () => {
    const { db, state } = fakeDb();

    await expect(
      updateVideoAnnotationsOpen(
        { videoId: "video_1", open: false, userId: "user_1" },
        db,
      ),
    ).resolves.toEqual({ id: "video_1", annotationsOpen: false });
    expect(state.videos[0]?.annotationsOpen).toBe(false);

    await updateVideoAnnotationsOpen(
      { videoId: "video_1", open: true, userId: "user_1" },
      db,
    );
    expect(state.videos[0]?.annotationsOpen).toBe(true);
  });

  it("refuses a caller who is not a Member of the organization", async () => {
    const { db, state } = fakeDb({ membership: null });

    await expect(
      updateVideoAnnotationsOpen(
        { videoId: "video_1", open: false, userId: "user_2" },
        db,
      ),
    ).rejects.toThrow(
      new ForbiddenError("You are not a member of this project."),
    );
    expect(state.videos[0]?.annotationsOpen).toBe(true);
  });

  it("answers not found for an unknown Video", async () => {
    const { db } = fakeDb({ hasVideo: false });

    await expect(
      updateVideoAnnotationsOpen(
        { videoId: "video_1", open: false, userId: "user_1" },
        db,
      ),
    ).rejects.toThrow(new NotFoundError("Video not found."));
  });
});
