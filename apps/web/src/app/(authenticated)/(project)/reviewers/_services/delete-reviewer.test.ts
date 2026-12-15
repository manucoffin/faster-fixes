import { ForbiddenError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const { deleteReviewer } = await import("./delete-reviewer");

type FakeDb = NonNullable<Parameters<typeof deleteReviewer>[1]>;

const attachmentFiles = [
  { id: "attachment_1", organizationId: "org_1", assetId: "asset_1" },
  { id: "attachment_2", organizationId: "org_1", assetId: null },
];

function fakeDb(membership: { id: string } | null = { id: "member_1" }) {
  const db = {
    reviewer: {
      findUnique: vi.fn().mockResolvedValue({
        id: "reviewer_1",
        project: { organizationId: "org_1" },
      }),
      delete: vi.fn().mockResolvedValue({ id: "reviewer_1" }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    attachment: {
      // The files as read before the deletion; gone once it ran.
      findMany: vi.fn(({ where }: { where: { id?: unknown } }) =>
        Promise.resolve(where.id ? [] : attachmentFiles),
      ),
    },
    asset: { deleteMany: vi.fn() },
  };
  return db as typeof db & FakeDb;
}

const input = { reviewerId: "reviewer_1", userId: "user_1" };

describe("deleteReviewer", () => {
  beforeEach(() => {
    deleteStorageObjects.mockClear();
  });

  it("frees the files of the Attachments that go with the Reviewer, an upload not yet attached included", async () => {
    const db = fakeDb();

    await expect(deleteReviewer(input, db)).resolves.toEqual({
      id: "reviewer_1",
    });

    expect(db.attachment.findMany).toHaveBeenNthCalledWith(1, {
      where: {
        OR: [
          {
            OR: [
              { feedback: { reviewerId: "reviewer_1" } },
              { comment: { feedback: { reviewerId: "reviewer_1" } } },
            ],
          },
          { comment: { authorReviewerId: "reviewer_1" } },
          { uploaderReviewerId: "reviewer_1" },
        ],
      },
      select: { id: true, organizationId: true, assetId: true },
    });
    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "attachments/org_1/attachment_1/file",
      "attachments/org_1/attachment_2/file",
    ]);
    expect(db.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["asset_1"] } },
    });
  });

  it("frees nothing when the caller is neither owner nor admin", async () => {
    const db = fakeDb(null);

    await expect(deleteReviewer(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.reviewer.delete).not.toHaveBeenCalled();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });
});
