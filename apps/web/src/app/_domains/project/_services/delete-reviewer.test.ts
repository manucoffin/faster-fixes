import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { deleteAssets, deleteStorageObjects } = vi.hoisted(() => ({
  deleteAssets: vi.fn(),
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/delete-assets", () => ({ deleteAssets }));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const { deleteReviewer } = await import("./delete-reviewer");

type Options = Parameters<typeof deleteReviewer>[1];
type FakeDb = NonNullable<Options["db"]>;

const deleteSnapshots = vi.fn<Options["deleteWebhookSnapshots"]>(
  async () => {},
);

const attachmentFiles = [
  { id: "attachment_1", organizationId: "org_1", assetId: "asset_1" },
  { id: "attachment_2", organizationId: "org_1", assetId: null },
];

type FeedbackFiles = {
  id: string;
  screenshotId: string | null;
  recordingId: string | null;
  audioSegments: Array<{ assetId: string }>;
  joinedAudioId: string | null;
};

function fakeDb({
  reviewer = { projectId: "project_1" },
  membership = { id: "member_1" },
  feedbacks = [] as FeedbackFiles[],
}: {
  reviewer?: { projectId: string } | null;
  membership?: { id: string } | null;
  feedbacks?: FeedbackFiles[];
} = {}) {
  const reviewerTable = {
    findUnique: vi.fn().mockResolvedValue(reviewer),
    delete: vi.fn().mockResolvedValue({ id: "reviewer_1" }),
  };
  // Marked, so a test tells the transaction client from the outer one.
  const tx = { reviewer: reviewerTable, isTransaction: true };
  const db = {
    reviewer: reviewerTable,
    $transaction: vi.fn(async (run: (client: typeof tx) => Promise<unknown>) =>
      run(tx),
    ),
    project: {
      findUnique: vi.fn().mockResolvedValue({
        id: "project_1",
        organizationId: "org_1",
        domain: "client.com",
      }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: { findMany: vi.fn().mockResolvedValue(feedbacks) },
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

const asMember = {
  reviewerId: "reviewer_1",
  actor: { kind: "user" as const, userId: "user_1" },
};

const asToken = (projectIds: string[]) => ({
  reviewerId: "reviewer_1",
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds,
});

describe("deleteReviewer", () => {
  beforeEach(() => {
    deleteAssets.mockReset();
    deleteStorageObjects.mockClear();
    deleteSnapshots.mockClear();
  });

  it("frees the files of the Attachments that go with the Reviewer, an upload not yet attached included", async () => {
    const db = fakeDb();

    await expect(
      deleteReviewer(asMember, { db, deleteWebhookSnapshots: deleteSnapshots }),
    ).resolves.toEqual({ id: "reviewer_1" });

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

  it("frees the Screenshots and the Recordings with their audio segments and joined audio of the Reviewer's Feedback", async () => {
    const db = fakeDb({
      feedbacks: [
        {
          id: "feedback_1",
          screenshotId: "asset_shot",
          recordingId: "asset_events",
          audioSegments: [{ assetId: "asset_audio_1" }],
          joinedAudioId: "asset_joined",
        },
        {
          id: "feedback_2",
          screenshotId: null,
          recordingId: null,
          audioSegments: [],
          joinedAudioId: null,
        },
      ],
    });

    await deleteReviewer(asMember, {
      db,
      deleteWebhookSnapshots: deleteSnapshots,
    });

    // Only the Reviewer's own Feedback is read, so no file of another
    // Reviewer is freed.
    expect(db.feedback.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { reviewerId: "reviewer_1" } }),
    );
    expect(deleteAssets).toHaveBeenCalledWith([
      "asset_shot",
      "asset_events",
      "asset_audio_1",
      "asset_joined",
    ]);
  });

  it("clears the Webhook event snapshots of the deleted Feedback in the transaction, before the deletion", async () => {
    const db = fakeDb({
      feedbacks: [
        {
          id: "feedback_1",
          screenshotId: null,
          recordingId: null,
          audioSegments: [],
          joinedAudioId: null,
        },
      ],
    });

    await deleteReviewer(asMember, {
      db,
      deleteWebhookSnapshots: deleteSnapshots,
    });

    expect(deleteSnapshots).toHaveBeenCalledWith(
      { feedbackIds: ["feedback_1"] },
      { db: expect.objectContaining({ isTransaction: true }) },
    );
    expect(deleteSnapshots.mock.invocationCallOrder[0]).toBeLessThan(
      db.reviewer.delete.mock.invocationCallOrder[0]!,
    );
  });

  it("frees nothing when the caller is neither owner nor admin", async () => {
    const db = fakeDb({ membership: null });

    await expect(
      deleteReviewer(asMember, { db, deleteWebhookSnapshots: deleteSnapshots }),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
    expect(db.reviewer.delete).not.toHaveBeenCalled();
    expect(deleteSnapshots).not.toHaveBeenCalled();
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("lets an API token delete a Reviewer of a Project it covers, with no membership asked", async () => {
    const db = fakeDb({ membership: null });

    await expect(
      deleteReviewer(asToken(["project_1"]), {
        db,
        deleteWebhookSnapshots: deleteSnapshots,
      }),
    ).resolves.toEqual({ id: "reviewer_1" });
    expect(db.member.findFirst).not.toHaveBeenCalled();
    expect(db.reviewer.delete).toHaveBeenCalledWith({
      where: { id: "reviewer_1" },
    });
  });

  it("reports a Reviewer outside the token's coverage as not found, and deletes nothing", async () => {
    const db = fakeDb();

    await expect(
      deleteReviewer(asToken(["project_2"]), {
        db,
        deleteWebhookSnapshots: deleteSnapshots,
      }),
    ).rejects.toThrow(new NotFoundError("Project not found."));
    expect(db.reviewer.delete).not.toHaveBeenCalled();
    expect(deleteAssets).not.toHaveBeenCalled();
  });

  it("reports an unknown Reviewer as not found", async () => {
    const db = fakeDb({ reviewer: null });

    await expect(
      deleteReviewer(asMember, { db, deleteWebhookSnapshots: deleteSnapshots }),
    ).rejects.toThrow(new NotFoundError("Reviewer not found."));
  });
});
