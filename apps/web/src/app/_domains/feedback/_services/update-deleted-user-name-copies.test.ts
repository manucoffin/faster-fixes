import { describe, expect, it, vi } from "vitest";

import { updateDeletedUserNameCopies } from "./update-deleted-user-name-copies";

type FakeDb = NonNullable<Parameters<typeof updateDeletedUserNameCopies>[1]>;

function fakeDb(citing: { id: string; data: unknown }[] = []) {
  return {
    comment: { updateMany: vi.fn() },
    activityEntry: {
      updateMany: vi.fn(),
      findMany: vi.fn().mockResolvedValue(citing),
      update: vi.fn(),
    },
  } as unknown as FakeDb & {
    comment: { updateMany: ReturnType<typeof vi.fn> };
    activityEntry: {
      updateMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
}

describe("updateDeletedUserNameCopies", () => {
  it('names the User "Deleted user" on their Comments and the entries they made', async () => {
    const db = fakeDb();

    await updateDeletedUserNameCopies({ userId: "user_1" }, db);

    expect(db.comment.updateMany).toHaveBeenCalledWith({
      where: { authorUserId: "user_1" },
      data: { authorName: "Deleted user" },
    });
    expect(db.activityEntry.updateMany).toHaveBeenCalledWith({
      where: { actorUserId: "user_1" },
      data: { actorName: "Deleted user" },
    });
  });

  it("renames the author of a deleted Comment the User wrote", async () => {
    const db = fakeDb([
      {
        id: "entry_1",
        data: {
          visibility: "internal",
          author: { kind: "user", id: "user_1", name: "Alex Martin" },
        },
      },
    ]);

    await updateDeletedUserNameCopies({ userId: "user_1" }, db);

    expect(db.activityEntry.update).toHaveBeenCalledWith({
      where: { id: "entry_1" },
      data: {
        data: {
          visibility: "internal",
          author: { kind: "user", id: "user_1", name: "Deleted user" },
        },
      },
    });
  });
});
