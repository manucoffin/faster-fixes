import { NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteStorageObjects = vi.fn<(keys: string[]) => Promise<unknown>>();

vi.mock("@/server/storage/objects", () => ({
  deleteStorageObjects: (keys: string[]) => deleteStorageObjects(keys),
}));

const { deleteUser } = await import("./delete-user");

function fakeDb(
  user: { id: string } | null,
  testimonials: { photoKey: string | null }[] = [],
  soleMemberOrganizations: { id: string }[] = [],
) {
  const db = {
    organization: {
      findMany: vi.fn().mockResolvedValue(soleMemberOrganizations),
      findUnique: vi.fn().mockResolvedValue({ logo: null }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    subscription: { findMany: vi.fn().mockResolvedValue([]) },
    testimonialRequest: {
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    feedback: { findMany: vi.fn().mockResolvedValue([]) },
    video: { findMany: vi.fn().mockResolvedValue([]) },
    attachment: { findMany: vi.fn().mockResolvedValue([]) },
    comment: { updateMany: vi.fn() },
    activityEntry: {
      updateMany: vi.fn(),
      findMany: vi.fn().mockResolvedValue([]),
    },
    testimonial: {
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
        where.userId === user?.id
          ? testimonials.filter(({ photoKey }) => photoKey)
          : [],
      ),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue(user),
      delete: vi
        .fn()
        .mockResolvedValue({ id: "user_1", email: "gone@example.com" }),
    },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return db as unknown as NonNullable<Parameters<typeof deleteUser>[1]>;
}

describe("deleteUser", () => {
  beforeEach(() => {
    deleteStorageObjects.mockReset().mockResolvedValue({ errors: [] });
  });

  it("reports an unknown User as a not found domain error", async () => {
    await expect(
      deleteUser({ userId: "absent" }, fakeDb(null)),
    ).rejects.toThrow(new NotFoundError("User not found"));
  });

  it('names the User "Deleted user" on their Comments and Activity entries before deleting them', async () => {
    const db = fakeDb({ id: "user_1" });

    await deleteUser({ userId: "user_1" }, db);

    expect(db.comment.updateMany).toHaveBeenCalledWith({
      where: { authorUserId: "user_1" },
      data: { authorName: "Deleted user" },
    });
    expect(db.activityEntry.updateMany).toHaveBeenCalledWith({
      where: { actorUserId: "user_1" },
      data: { actorName: "Deleted user" },
    });
    const [deletedAt] = vi.mocked(db.user.delete).mock.invocationCallOrder;
    for (const { updateMany } of [db.comment, db.activityEntry]) {
      expect(vi.mocked(updateMany).mock.invocationCallOrder[0]).toBeLessThan(
        deletedAt!,
      );
    }
  });

  it("returns the deleted identifiers", async () => {
    await expect(
      deleteUser({ userId: "user_1" }, fakeDb({ id: "user_1" })),
    ).resolves.toEqual({
      success: true,
      user: { id: "user_1", email: "gone@example.com" },
    });
  });

  it("deletes the Testimonial photo object of the User", async () => {
    await deleteUser(
      { userId: "user_1" },
      fakeDb({ id: "user_1" }, [
        { photoKey: "testimonial-photos/request_1/100.png" },
      ]),
    );

    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "testimonial-photos/request_1/100.png",
    ]);
  });

  it("touches no storage when the User has no Testimonial photo", async () => {
    await deleteUser(
      { userId: "user_1" },
      fakeDb({ id: "user_1" }, [{ photoKey: null }]),
    );

    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("deletes the Organization the User was the only Member of, once the User is gone", async () => {
    const db = fakeDb({ id: "user_1" }, [], [{ id: "org_1" }]);

    await deleteUser({ userId: "user_1" }, db);

    expect(db.organization.deleteMany).toHaveBeenCalledExactlyOnceWith({
      where: { id: "org_1", members: { none: {} } },
    });
    expect(vi.mocked(db.user.delete).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(db.organization.deleteMany).mock.invocationCallOrder[0]!,
    );
  });

  it("deletes no Organization for a User who shares all of theirs", async () => {
    const db = fakeDb({ id: "user_1" });

    await deleteUser({ userId: "user_1" }, db);

    expect(db.organization.deleteMany).not.toHaveBeenCalled();
  });

  it("still deletes the User when the photo cannot be removed", async () => {
    deleteStorageObjects.mockRejectedValue(new Error("Storage unavailable"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      deleteUser(
        { userId: "user_1" },
        fakeDb({ id: "user_1" }, [
          { photoKey: "testimonial-photos/request_1/100.png" },
        ]),
      ),
    ).resolves.toMatchObject({ success: true });
  });
});
