import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { deleteLabel } from "./delete-label";

type FakeDb = NonNullable<Parameters<typeof deleteLabel>[1]>;

function fakeDb({
  label = { organizationId: "org_1" } as { organizationId: string } | null,
  role = "owner" as string | null,
  deleted = 1,
} = {}) {
  const db = {
    member: {
      findFirst: vi
        .fn()
        .mockResolvedValue(
          role && { role, user: { name: "Ada", email: "a@x.io" } },
        ),
    },
    label: {
      findUnique: vi.fn().mockResolvedValue(label),
      deleteMany: vi.fn().mockResolvedValue({ count: deleted }),
    },
    feedback: { update: vi.fn() },
    activityEntry: { create: vi.fn() },
  };
  return { db, fake: db as unknown as FakeDb };
}

const input = { labelId: "label_1", userId: "user_1" };

describe("deleteLabel", () => {
  it.each(["owner", "admin"])("deletes the Label for an %s", async (role) => {
    const { db, fake } = fakeDb({ role });

    await expect(deleteLabel(input, fake)).resolves.toEqual({ id: "label_1" });
    expect(db.label.deleteMany).toHaveBeenCalledWith({
      where: { id: "label_1" },
    });
  });

  it("writes no Activity entry and leaves every Feedback alone", async () => {
    const { db, fake } = fakeDb();

    await deleteLabel(input, fake);

    expect(db.activityEntry.create).not.toHaveBeenCalled();
    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  it("refuses a plain member", async () => {
    const { db, fake } = fakeDb({ role: "member" });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.label.deleteMany).not.toHaveBeenCalled();
  });

  it("refuses someone who is no Member of the Label's Organization", async () => {
    const { db, fake } = fakeDb({ role: null });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(db.label.deleteMany).not.toHaveBeenCalled();
  });

  it("answers a missing Label as not found", async () => {
    const { fake } = fakeDb({ label: null });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("answers a Label deleted meanwhile as not found", async () => {
    const { fake } = fakeDb({ deleted: 0 });

    await expect(deleteLabel(input, fake)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});
