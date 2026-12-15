import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { deleteAssets } from "@/server/storage/delete-assets";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteFeedbacks } from "./delete-feedbacks";

vi.mock("@/server/storage/delete-assets", () => ({
  deleteAssets: vi.fn().mockResolvedValue(undefined),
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

type FakeDb = NonNullable<Parameters<typeof deleteFeedbacks>[1]>;

const deleteSnapshots = vi.fn<
  NonNullable<Parameters<typeof deleteFeedbacks>[2]>
>(async () => {});

type FakeState = {
  project: { organizationId: string } | null;
  membership: { id: string } | null;
  candidates?: Array<{
    id?: string;
    screenshotId: string | null;
    recordingId: string | null;
    audioSegments: Array<{ assetId: string }>;
    joinedAudioId?: string | null;
  }>;
  deletedCount?: number;
  orphanedAssets?: Array<{ id: string }>;
  attachments?: typeof attachmentFiles;
  // Attachments whose Feedback was restored between the read and the delete.
  keptAttachmentIds?: string[];
};

function fakeDb({
  project,
  membership,
  candidates = [],
  deletedCount = candidates.length,
  orphanedAssets = [],
  attachments = [],
  keptAttachmentIds = [],
}: FakeState) {
  const feedbackTable = {
    findMany: vi.fn().mockResolvedValue(
      candidates.map((row, index) => ({
        id: `feedback_${index + 1}`,
        joinedAudioId: null,
        ...row,
      })),
    ),
    deleteMany: vi.fn().mockResolvedValue({ count: deletedCount }),
  };
  // Marked, so a test tells the transaction client from the outer one.
  const tx = { feedback: feedbackTable, isTransaction: true };
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: feedbackTable,
    asset: {
      findMany: vi.fn().mockResolvedValue(orphanedAssets),
      deleteMany: vi.fn(),
    },
    attachment: {
      findMany: vi.fn(({ where }: { where: { id?: unknown } }) =>
        Promise.resolve(
          where.id ? keptAttachmentIds.map((id) => ({ id })) : attachments,
        ),
      ),
    },
    $transaction: vi.fn(async (run: (client: typeof tx) => Promise<unknown>) =>
      run(tx),
    ),
  } as unknown as FakeDb;
}

const project = { organizationId: "org_1" };
const member = { id: "member_1" };

const input = {
  projectId: "project_1",
  feedbackIds: ["feedback_1", "feedback_2", "feedback_3"],
  userId: "user_1",
};

const scopedWhere = {
  id: { in: input.feedbackIds },
  projectId: "project_1",
  status: "archived",
};

describe("deleteFeedbacks", () => {
  beforeEach(() => {
    vi.mocked(deleteAssets).mockClear();
    deleteSnapshots.mockClear();
    deleteStorageObjects.mockClear();
  });

  it("reports an unknown project as not found", async () => {
    const db = fakeDb({ project: null, membership: null });

    await expect(deleteFeedbacks(input, db, deleteSnapshots)).rejects.toThrow(
      new NotFoundError("Project not found."),
    );
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    const db = fakeDb({ project, membership: null });

    await expect(deleteFeedbacks(input, db, deleteSnapshots)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(db.feedback.deleteMany).not.toHaveBeenCalled();
  });

  it("deletes only archived feedback of the project and reports the real count", async () => {
    const db = fakeDb({
      project,
      membership: member,
      candidates: [
        { screenshotId: null, recordingId: null, audioSegments: [] },
        { screenshotId: null, recordingId: null, audioSegments: [] },
      ],
    });

    await expect(deleteFeedbacks(input, db, deleteSnapshots)).resolves.toEqual({
      deleted: 2,
      requested: 3,
    });
    expect(db.feedback.findMany).toHaveBeenCalledWith({
      where: scopedWhere,
      select: {
        id: true,
        screenshotId: true,
        recordingId: true,
        audioSegments: { select: { assetId: true } },
        joinedAudioId: true,
      },
    });
    expect(db.feedback.deleteMany).toHaveBeenCalledWith({
      where: scopedWhere,
    });
  });

  it("removes the snapshots of the deleted feedback's Webhook events in the deletion's transaction, before the rows go", async () => {
    const db = fakeDb({
      project,
      membership: member,
      candidates: [
        {
          id: "feedback_1",
          screenshotId: null,
          recordingId: null,
          audioSegments: [],
        },
        {
          id: "feedback_3",
          screenshotId: null,
          recordingId: null,
          audioSegments: [],
        },
      ],
    });
    const order: string[] = [];
    deleteSnapshots.mockImplementationOnce(async () => {
      order.push("snapshots");
    });
    vi.mocked(db.feedback.deleteMany).mockImplementationOnce((async () => {
      order.push("feedback");
      return { count: 2 };
    }) as never);

    await deleteFeedbacks(input, db, deleteSnapshots);

    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(deleteSnapshots).toHaveBeenCalledWith(
      { feedbackIds: ["feedback_1", "feedback_3"] },
      { db: expect.objectContaining({ isTransaction: true }) },
    );
    expect(order).toEqual(["snapshots", "feedback"]);
  });

  it("counts a repeated id once", async () => {
    const db = fakeDb({ project, membership: member });

    await expect(
      deleteFeedbacks(
        { ...input, feedbackIds: ["feedback_1", "feedback_1"] },
        db,
        deleteSnapshots,
      ),
    ).resolves.toEqual({ deleted: 0, requested: 1 });
  });

  it("deletes nothing when no id is still archived in the project", async () => {
    const db = fakeDb({ project, membership: member });

    await expect(deleteFeedbacks(input, db, deleteSnapshots)).resolves.toEqual({
      deleted: 0,
      requested: 3,
    });
    expect(db.feedback.deleteMany).not.toHaveBeenCalled();
    expect(deleteSnapshots).not.toHaveBeenCalled();
    expect(deleteAssets).not.toHaveBeenCalled();
  });

  it("frees only the screenshots and Recordings no feedback references anymore", async () => {
    const db = fakeDb({
      project,
      membership: member,
      candidates: [
        {
          screenshotId: "asset_1",
          recordingId: "recording_1",
          audioSegments: [],
        },
        { screenshotId: "asset_2", recordingId: null, audioSegments: [] },
        { screenshotId: null, recordingId: "recording_2", audioSegments: [] },
      ],
      orphanedAssets: [{ id: "asset_1" }, { id: "recording_1" }],
    });

    await deleteFeedbacks(input, db, deleteSnapshots);

    expect(db.asset.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["asset_1", "recording_1", "asset_2", "recording_2"] },
        feedbackScreenshots: { none: {} },
        feedbackRecordings: { none: {} },
        feedbackAudio: { none: {} },
        feedbackJoinedAudio: { none: {} },
      },
      select: { id: true },
    });
    expect(deleteAssets).toHaveBeenCalledWith(["asset_1", "recording_1"]);
  });

  it("frees the events and every audio segment of a narrated Recording no feedback references anymore", async () => {
    const db = fakeDb({
      project,
      membership: member,
      candidates: [
        {
          screenshotId: null,
          recordingId: "events_1",
          audioSegments: [{ assetId: "audio_1" }, { assetId: "audio_2" }],
        },
      ],
      orphanedAssets: [
        { id: "events_1" },
        { id: "audio_1" },
        { id: "audio_2" },
      ],
    });

    await deleteFeedbacks(input, db, deleteSnapshots);

    expect(db.asset.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["events_1", "audio_1", "audio_2"] },
        feedbackScreenshots: { none: {} },
        feedbackRecordings: { none: {} },
        feedbackAudio: { none: {} },
        feedbackJoinedAudio: { none: {} },
      },
      select: { id: true },
    });
    expect(deleteAssets).toHaveBeenCalledWith([
      "events_1",
      "audio_1",
      "audio_2",
    ]);
  });

  it("frees the joined audio of a narrated Recording no feedback references anymore", async () => {
    const db = fakeDb({
      project,
      membership: member,
      candidates: [
        {
          screenshotId: null,
          recordingId: "events_1",
          audioSegments: [],
          joinedAudioId: "joined_1",
        },
        {
          screenshotId: null,
          recordingId: "events_2",
          audioSegments: [{ assetId: "audio_1" }],
        },
      ],
      orphanedAssets: [
        { id: "events_1" },
        { id: "joined_1" },
        { id: "events_2" },
        { id: "audio_1" },
      ],
    });

    await deleteFeedbacks(input, db, deleteSnapshots);

    expect(db.asset.findMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["events_1", "joined_1", "events_2", "audio_1"] },
        feedbackScreenshots: { none: {} },
        feedbackRecordings: { none: {} },
        feedbackAudio: { none: {} },
        feedbackJoinedAudio: { none: {} },
      },
      select: { id: true },
    });
    expect(deleteAssets).toHaveBeenCalledWith([
      "events_1",
      "joined_1",
      "events_2",
      "audio_1",
    ]);
  });

  it("frees the files of the Attachments of the deleted feedback and of their Comments", async () => {
    const db = fakeDb({
      project,
      membership: member,
      candidates: [
        { screenshotId: null, recordingId: null, audioSegments: [] },
        { screenshotId: null, recordingId: null, audioSegments: [] },
      ],
      attachments: attachmentFiles,
    });

    await deleteFeedbacks(input, db, deleteSnapshots);

    expect(db.attachment.findMany).toHaveBeenNthCalledWith(1, {
      where: {
        OR: [
          { feedback: { id: { in: ["feedback_1", "feedback_2"] } } },
          {
            comment: {
              feedback: { id: { in: ["feedback_1", "feedback_2"] } },
            },
          },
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

  it("keeps the Attachment files of a feedback restored while the deletion ran", async () => {
    const db = fakeDb({
      project,
      membership: member,
      candidates: [
        { screenshotId: null, recordingId: null, audioSegments: [] },
        { screenshotId: null, recordingId: null, audioSegments: [] },
      ],
      deletedCount: 1,
      attachments: attachmentFiles,
      keptAttachmentIds: ["attachment_2"],
    });

    await deleteFeedbacks(input, db, deleteSnapshots);

    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "attachments/org_1/attachment_1/file",
    ]);
    expect(db.asset.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ["asset_attachment_1"] } },
    });
  });
});
