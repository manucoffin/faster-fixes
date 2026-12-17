import { describe, expect, it, vi } from "vitest";

import { updateDeletedUserNameCopies } from "./update-deleted-user-name-copies";

type FakeDb = NonNullable<Parameters<typeof updateDeletedUserNameCopies>[1]>;

type StoredEntry = { id: string; type: string; data: unknown };

// Answers the entries of the asked type whose data cites the id at the path.
function readPath(data: unknown, path: string[]) {
  return path.reduce<unknown>(
    (value, key) =>
      value && typeof value === "object"
        ? (value as Record<string, unknown>)[key]
        : undefined,
    data,
  );
}

function fakeDb(entries: StoredEntry[] = []) {
  return {
    comment: { updateMany: vi.fn() },
    activityEntry: {
      updateMany: vi.fn(),
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { type: string; data: { path: string[]; equals: string } };
        }) =>
          entries
            .filter(
              (entry) =>
                entry.type === where.type &&
                readPath(entry.data, where.data.path) === where.data.equals,
            )
            .map(({ id, data }) => ({ id, data })),
      ),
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
        type: "feedback.comment_deleted",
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

  it("keeps the MCP client the deleted Comment's author wrote through", async () => {
    const db = fakeDb([
      {
        id: "entry_1",
        type: "feedback.comment_deleted",
        data: {
          visibility: "internal",
          author: {
            kind: "user",
            id: "user_1",
            name: "Alex Martin",
            clientName: "Claude Code",
          },
        },
      },
    ]);

    await updateDeletedUserNameCopies({ userId: "user_1" }, db);

    expect(db.activityEntry.update).toHaveBeenCalledWith({
      where: { id: "entry_1" },
      data: {
        data: {
          visibility: "internal",
          author: {
            kind: "user",
            id: "user_1",
            name: "Deleted user",
            clientName: "Claude Code",
          },
        },
      },
    });
  });

  it("renames the User where an assignee change cites them, on either side", async () => {
    const alex = { id: "user_1", name: "Alex Martin" };
    const sam = { id: "user_2", name: "Sam Lee" };
    const db = fakeDb([
      {
        id: "entry_1",
        type: "feedback.assignee_changed",
        data: { previousAssignee: null, newAssignee: alex },
      },
      {
        id: "entry_2",
        type: "feedback.assignee_changed",
        data: { previousAssignee: alex, newAssignee: sam },
      },
      {
        id: "entry_3",
        type: "feedback.assignee_changed",
        data: { previousAssignee: sam, newAssignee: null },
      },
    ]);

    await updateDeletedUserNameCopies({ userId: "user_1" }, db);

    const deleted = { id: "user_1", name: "Deleted user" };
    expect(db.activityEntry.update).toHaveBeenCalledTimes(2);
    expect(db.activityEntry.update).toHaveBeenCalledWith({
      where: { id: "entry_2" },
      data: { data: { previousAssignee: deleted, newAssignee: sam } },
    });
    expect(db.activityEntry.update).toHaveBeenCalledWith({
      where: { id: "entry_1" },
      data: { data: { previousAssignee: null, newAssignee: deleted } },
    });
  });
});
