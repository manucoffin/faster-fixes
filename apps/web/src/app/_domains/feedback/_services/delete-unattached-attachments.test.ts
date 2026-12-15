import { beforeEach, describe, expect, it, vi } from "vitest";

const storedObjects = new Set<string>();
const deleteStorageObjects = vi.fn((keys: string[]) => {
  for (const key of keys) storedObjects.delete(key);
  return Promise.resolve({ errors: [] as unknown[] });
});

vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const { deleteUnattachedAttachments } =
  await import("./delete-unattached-attachments");

type FakeDb = NonNullable<Parameters<typeof deleteUnattachedAttachments>[1]>;

const NOW = new Date("2026-12-15T12:00:00Z");
const HOUR = 60 * 60 * 1000;

type AttachmentRow = {
  id: string;
  organizationId: string;
  state: string;
  assetId: string | null;
  feedbackId: string | null;
  commentId: string | null;
  createdAt: Date;
};

function attachmentRow(
  id: string,
  overrides: Partial<AttachmentRow> = {},
): AttachmentRow {
  return {
    id,
    organizationId: "org_1",
    state: "ready",
    assetId: `asset_${id}`,
    feedbackId: null,
    commentId: null,
    createdAt: new Date(NOW.getTime() - 25 * HOUR),
    ...overrides,
  };
}

const keyOf = (row: AttachmentRow) =>
  `attachments/${row.organizationId}/${row.id}/file`;

type AttachmentWhere = {
  feedbackId?: null;
  commentId?: null;
  createdAt?: { lte: Date };
  id?: { in: string[] };
};

// Applies the writes in memory, so a case asserts the rows it ends up holding.
// `attachBeforeDelete` attaches a row between the read and the delete.
function fakeDb(
  attachments: AttachmentRow[],
  assetIds: string[],
  attachBeforeDelete?: string,
) {
  const rows = new Map(attachments.map((row) => [row.id, row]));
  const assets = new Set(assetIds);
  const matches = (where: AttachmentWhere) =>
    [...rows.values()].filter(
      (row) =>
        (!("feedbackId" in where) || row.feedbackId === null) &&
        (!("commentId" in where) || row.commentId === null) &&
        (where.createdAt === undefined ||
          row.createdAt <= where.createdAt.lte) &&
        (where.id === undefined || where.id.in.includes(row.id)),
    );

  const db = {
    rows,
    assets,
    attachment: {
      findMany: vi.fn(({ where }: { where: AttachmentWhere }) =>
        Promise.resolve(matches(where)),
      ),
      deleteMany: vi.fn(({ where }: { where: AttachmentWhere }) => {
        const attached = attachBeforeDelete && rows.get(attachBeforeDelete);
        if (attached) attached.feedbackId = "feedback_1";
        const matching = matches(where);
        for (const row of matching) rows.delete(row.id);
        return Promise.resolve({ count: matching.length });
      }),
    },
    asset: {
      deleteMany: vi.fn(({ where }: { where: { id: { in: string[] } } }) => {
        for (const id of where.id.in) assets.delete(id);
        return Promise.resolve({ count: where.id.in.length });
      }),
    },
  };

  return db as typeof db & FakeDb;
}

describe("deleteUnattachedAttachments", () => {
  beforeEach(() => {
    storedObjects.clear();
    vi.clearAllMocks();
  });

  it("removes an unattached Attachment older than 24 hours, `ready` or `uploading`, with its file", async () => {
    const ready = attachmentRow("ready_old");
    const uploading = attachmentRow("uploading_old", {
      state: "uploading",
      assetId: null,
    });
    storedObjects.add(keyOf(ready));
    storedObjects.add(keyOf(uploading));
    const db = fakeDb([ready, uploading], ["asset_ready_old"]);

    const result = await deleteUnattachedAttachments(NOW, db);

    expect(result).toEqual({ deleted: 2 });
    expect(db.rows.size).toBe(0);
    expect(db.assets.size).toBe(0);
    expect(storedObjects.size).toBe(0);
  });

  it("leaves a younger unattached Attachment and an attached one alone", async () => {
    const young = attachmentRow("young", {
      createdAt: new Date(NOW.getTime() - 23 * HOUR),
    });
    const ofFeedback = attachmentRow("of_feedback", {
      feedbackId: "feedback_1",
    });
    const ofComment = attachmentRow("of_comment", { commentId: "comment_1" });
    for (const row of [young, ofFeedback, ofComment]) {
      storedObjects.add(keyOf(row));
    }
    const db = fakeDb(
      [young, ofFeedback, ofComment],
      ["asset_young", "asset_of_feedback", "asset_of_comment"],
    );

    const result = await deleteUnattachedAttachments(NOW, db);

    expect(result).toEqual({ deleted: 0 });
    expect([...db.rows.keys()]).toEqual(["young", "of_feedback", "of_comment"]);
    expect(db.assets.size).toBe(3);
    expect(storedObjects.size).toBe(3);
  });

  it("keeps an Attachment attached between the read and the delete, file included", async () => {
    const abandoned = attachmentRow("abandoned");
    const attachedMeanwhile = attachmentRow("attached_meanwhile");
    storedObjects.add(keyOf(abandoned));
    storedObjects.add(keyOf(attachedMeanwhile));
    const db = fakeDb(
      [abandoned, attachedMeanwhile],
      ["asset_abandoned", "asset_attached_meanwhile"],
      "attached_meanwhile",
    );

    const result = await deleteUnattachedAttachments(NOW, db);

    expect(result).toEqual({ deleted: 1 });
    expect([...db.rows.keys()]).toEqual(["attached_meanwhile"]);
    expect([...db.assets]).toEqual(["asset_attached_meanwhile"]);
    expect([...storedObjects]).toEqual([keyOf(attachedMeanwhile)]);
  });

  it("logs a storage failure and still removes the rows", async () => {
    const abandoned = attachmentRow("abandoned");
    const db = fakeDb([abandoned], ["asset_abandoned"]);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    deleteStorageObjects.mockRejectedValueOnce(new Error("storage down"));

    const result = await deleteUnattachedAttachments(NOW, db);

    expect(result).toEqual({ deleted: 1 });
    expect(db.rows.size).toBe(0);
    expect(db.assets.size).toBe(0);
    expect(logged).toHaveBeenCalledWith(
      "Failed to delete 1 storage objects:",
      expect.any(Error),
    );
    logged.mockRestore();
  });

  it("does nothing when no Attachment is unattached", async () => {
    const db = fakeDb([], []);

    await expect(deleteUnattachedAttachments(NOW, db)).resolves.toEqual({
      deleted: 0,
    });
    expect(db.attachment.deleteMany).not.toHaveBeenCalled();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });
});
