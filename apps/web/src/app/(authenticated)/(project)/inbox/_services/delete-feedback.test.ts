import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { deleteAsset } from "@/server/storage/delete-asset";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteFeedback } from "./delete-feedback";

vi.mock("@/server/storage/delete-asset", () => ({
  deleteAsset: vi.fn().mockResolvedValue(undefined),
}));
const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const attachmentFiles = [
  {
    id: "attachment_1",
    organizationId: "org_1",
    assetId: "asset_attachment_1",
  },
  {
    id: "attachment_2",
    organizationId: "org_1",
    assetId: "asset_attachment_2",
  },
];

type FakeDb = NonNullable<Parameters<typeof deleteFeedback>[1]>;

const deleteSnapshots = vi.fn<
  NonNullable<Parameters<typeof deleteFeedback>[2]>
>(async () => {});

type FakeFeedback = {
  status: string;
  screenshotId: string | null;
  recordingId: string | null;
  audioSegments: Array<{ assetId: string }>;
  joinedAudioId: string | null;
  project: { organizationId: string };
};

function fakeDb(
  feedback: FakeFeedback | null,
  membership: { id: string } | null,
  attachments: typeof attachmentFiles = [],
) {
  const feedbackTable = {
    findUnique: vi.fn().mockResolvedValue(feedback),
    delete: vi.fn().mockResolvedValue({ id: "feedback_1" }),
  };
  // Marked, so a test tells the transaction client from the outer one.
  const tx = { feedback: feedbackTable, isTransaction: true };
  return {
    feedback: feedbackTable,
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    attachment: {
      // The files as read before the deletion; gone once it ran.
      findMany: vi.fn(({ where }: { where: { id?: unknown } }) =>
        Promise.resolve(where.id ? [] : attachments),
      ),
    },
    asset: { deleteMany: vi.fn() },
    $transaction: vi.fn(async (run: (client: typeof tx) => Promise<unknown>) =>
      run(tx),
    ),
  } as unknown as FakeDb;
}

const archived: FakeFeedback = {
  status: "archived",
  screenshotId: null,
  recordingId: null,
  audioSegments: [],
  joinedAudioId: null,
  project: { organizationId: "org_1" },
};

const input = { feedbackId: "feedback_1", userId: "user_1" };

describe("deleteFeedback", () => {
  beforeEach(() => {
    vi.mocked(deleteAsset).mockClear();
    deleteSnapshots.mockClear();
    deleteStorageObjects.mockClear();
  });

  it("reports an unknown feedback as not found", async () => {
    await expect(
      deleteFeedback(input, fakeDb(null, null), deleteSnapshots),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a feedback that is not archived", async () => {
    const db = fakeDb({ ...archived, status: "new" }, { id: "member_1" });

    await expect(deleteFeedback(input, db, deleteSnapshots)).rejects.toThrow(
      new BadRequestError("Only archived feedback can be permanently deleted."),
    );
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(
      deleteFeedback(input, fakeDb(archived, null), deleteSnapshots),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("removes an archived feedback for a member caller", async () => {
    const db = fakeDb(archived, { id: "member_1" });

    await expect(deleteFeedback(input, db, deleteSnapshots)).resolves.toEqual({
      id: "feedback_1",
    });
    expect(db.feedback.delete).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
    });
  });

  it("removes the snapshots of the feedback's Webhook events in the deletion's transaction, before the row goes", async () => {
    const db = fakeDb(archived, { id: "member_1" });
    const order: string[] = [];
    deleteSnapshots.mockImplementationOnce(async () => {
      order.push("snapshots");
    });
    vi.mocked(db.feedback.delete).mockImplementationOnce((async () => {
      order.push("feedback");
      return { id: "feedback_1" };
    }) as never);

    await deleteFeedback(input, db, deleteSnapshots);

    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(deleteSnapshots).toHaveBeenCalledWith(
      { feedbackIds: ["feedback_1"] },
      { db: expect.objectContaining({ isTransaction: true }) },
    );
    expect(order).toEqual(["snapshots", "feedback"]);
  });

  it("removes no snapshot when the feedback is refused", async () => {
    const db = fakeDb({ ...archived, status: "new" }, { id: "member_1" });

    await expect(deleteFeedback(input, db, deleteSnapshots)).rejects.toThrow();
    expect(deleteSnapshots).not.toHaveBeenCalled();
  });

  it("frees the screenshot and the Recording of the feedback", async () => {
    const db = fakeDb(
      { ...archived, screenshotId: "asset_1", recordingId: "recording_1" },
      { id: "member_1" },
    );

    await deleteFeedback(input, db, deleteSnapshots);

    expect(deleteAsset).toHaveBeenCalledWith("asset_1");
    expect(deleteAsset).toHaveBeenCalledWith("recording_1");
  });

  it("frees the files of the Attachments of the feedback and of its Comments", async () => {
    const db = fakeDb(archived, { id: "member_1" }, attachmentFiles);

    await deleteFeedback(input, db, deleteSnapshots);

    expect(db.attachment.findMany).toHaveBeenNthCalledWith(1, {
      where: {
        OR: [
          { feedback: { id: "feedback_1" } },
          { comment: { feedback: { id: "feedback_1" } } },
        ],
      },
      select: { id: true, organizationId: true, assetId: true },
    });
    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "attachments/org_1/attachment_1/file",
      "attachments/org_1/attachment_2/file",
    ]);
    expect(db.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["asset_attachment_1", "asset_attachment_2"] } },
    });
  });

  it("frees no Attachment file when the feedback is refused", async () => {
    const db = fakeDb(
      { ...archived, status: "new" },
      { id: "member_1" },
      attachmentFiles,
    );

    await expect(deleteFeedback(input, db, deleteSnapshots)).rejects.toThrow();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("frees the events and every audio segment of a narrated Recording", async () => {
    const db = fakeDb(
      {
        ...archived,
        recordingId: "events_1",
        audioSegments: [{ assetId: "audio_1" }, { assetId: "audio_2" }],
      },
      { id: "member_1" },
    );

    await deleteFeedback(input, db, deleteSnapshots);

    expect(db.feedback.findUnique).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      include: {
        project: { select: { organizationId: true } },
        audioSegments: { select: { assetId: true } },
      },
    });
    expect(vi.mocked(deleteAsset).mock.calls).toEqual([
      ["events_1"],
      ["audio_1"],
      ["audio_2"],
    ]);
  });

  it("frees the joined audio of a narrated Recording", async () => {
    const db = fakeDb(
      { ...archived, recordingId: "events_1", joinedAudioId: "joined_1" },
      { id: "member_1" },
    );

    await deleteFeedback(input, db, deleteSnapshots);

    expect(vi.mocked(deleteAsset).mock.calls).toEqual([
      ["events_1"],
      ["joined_1"],
    ]);
    expect(db.feedback.delete).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
    });
  });
});
