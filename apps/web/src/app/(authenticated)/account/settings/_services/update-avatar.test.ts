import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteStorageObject = vi.fn();
vi.mock("@/server/storage/objects", () => ({ deleteStorageObject }));

const { updateAvatar } = await import("./update-avatar");

function fakeDb(image: string | null) {
  return {
    user: { findUniqueOrThrow: vi.fn().mockResolvedValue({ image }) },
  } as unknown as NonNullable<Parameters<typeof updateAvatar>[1]>;
}

beforeEach(() => {
  deleteStorageObject.mockReset();
});

describe("updateAvatar", () => {
  it("deletes the previous avatar of the User", async () => {
    const key = "user-avatars/user_1/1700000000000.png";

    await updateAvatar({ userId: "user_1" }, fakeDb(key));

    expect(deleteStorageObject).toHaveBeenCalledExactlyOnceWith({ key });
  });

  it.each([
    "feedback-screenshots/project_1/shot.png",
    "user-avatars/user_2/1700000000000.png",
    "user-avatars/user_1/../../feedback-screenshots/shot.png",
    "https://avatars.test/user_1.png",
    null,
  ])("deletes nothing when the image is %s", async (image) => {
    await updateAvatar({ userId: "user_1" }, fakeDb(image));

    expect(deleteStorageObject).not.toHaveBeenCalled();
  });
});
