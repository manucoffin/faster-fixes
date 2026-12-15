import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { beforeEach, describe, expect, it, vi } from "vitest";

const deleteAssets = vi.fn();

vi.mock("@/server/storage/delete-assets", () => ({ deleteAssets }));
const deleteStorageObjects = vi.fn(async () => ({ errors: [] }));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const attachmentFilesOfProject = [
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

const { deleteProject } = await import("./delete-project");

type FakeDb = NonNullable<Parameters<typeof deleteProject>[1]["db"]>;

const deleteSnapshots = vi.fn<
  Parameters<typeof deleteProject>[1]["deleteWebhookSnapshots"]
>(async () => {});

type VideoAssets = { fileAssetId: string | null; posterAssetId: string | null };
type FeedbackAssets = {
  screenshotId: string | null;
  recordingId: string | null;
  audioSegments: Array<{ assetId: string }>;
  joinedAudioId?: string | null;
};

function fakeDb({
  project = { id: "project_1", organizationId: "org_1" },
  membership = { id: "member_1" },
  screenshots = [] as FeedbackAssets[],
  videos = [] as VideoAssets[],
  attachmentFiles = [] as typeof attachmentFilesOfProject,
}: {
  project?: { id: string; organizationId: string } | null;
  membership?: { id: string } | null;
  screenshots?: FeedbackAssets[];
  videos?: VideoAssets[];
  attachmentFiles?: typeof attachmentFilesOfProject;
} = {}) {
  const projectTable = {
    findUnique: vi.fn().mockResolvedValue(project),
    delete: vi.fn().mockResolvedValue(project),
  };
  // Marked, so a test tells the transaction client from the outer one.
  const tx = { project: projectTable, isTransaction: true };
  return {
    project: projectTable,
    $transaction: vi.fn(async (run: (client: typeof tx) => Promise<unknown>) =>
      run(tx),
    ),
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: {
      findMany: vi
        .fn()
        .mockResolvedValue(
          screenshots.map((row) => ({ joinedAudioId: null, ...row })),
        ),
    },
    video: { findMany: vi.fn().mockResolvedValue(videos) },
    attachment: {
      // The files as read before the deletion; gone once it ran.
      findMany: vi.fn(({ where }: { where: { id?: unknown } }) =>
        Promise.resolve(where.id ? [] : attachmentFiles),
      ),
    },
    asset: { deleteMany: vi.fn() },
  } as unknown as FakeDb;
}

const input = {
  projectId: "project_1",
  actor: { kind: "user" as const, userId: "user_1" },
};

const asToken = (projectIds: string[]) => ({
  projectId: "project_1",
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds,
});

describe("deleteProject", () => {
  beforeEach(() => {
    deleteAssets.mockReset();
    deleteSnapshots.mockClear();
  });

  it("reports an unknown project as not found", async () => {
    const db = fakeDb({ project: null });

    await expect(
      deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots }),
    ).rejects.toThrow(new NotFoundError("Project not found."));
    expect(db.project.delete).not.toHaveBeenCalled();
  });

  it("frees the files of the Attachments of its Feedback and their Comments once the project is deleted", async () => {
    const db = fakeDb({ attachmentFiles: attachmentFilesOfProject });

    await deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots });

    expect(db.attachment.findMany).toHaveBeenNthCalledWith(1, {
      where: {
        OR: [
          { feedback: { projectId: "project_1" } },
          { comment: { feedback: { projectId: "project_1" } } },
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

  it("refuses a caller who is neither owner nor admin of the organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(
      deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots }),
    ).rejects.toThrow(
      new ForbiddenError("Only owners and admins can delete a Project."),
    );
    expect(db.project.delete).not.toHaveBeenCalled();
    expect(deleteAssets).not.toHaveBeenCalled();
    expect(deleteSnapshots).not.toHaveBeenCalled();
  });

  it("lets an API token delete a Project it covers, with no membership asked", async () => {
    const db = fakeDb({ membership: null });

    await expect(
      deleteProject(asToken(["project_1"]), {
        db,
        deleteWebhookSnapshots: deleteSnapshots,
      }),
    ).resolves.toEqual({ id: "project_1" });
    expect(db.member.findFirst).not.toHaveBeenCalled();
    expect(db.project.delete).toHaveBeenCalledWith({
      where: { id: "project_1" },
    });
  });

  it("reports a Project outside the token's coverage as not found, and deletes nothing", async () => {
    const db = fakeDb();

    await expect(
      deleteProject(asToken(["project_2"]), {
        db,
        deleteWebhookSnapshots: deleteSnapshots,
      }),
    ).rejects.toThrow(new NotFoundError("Project not found."));
    expect(db.project.delete).not.toHaveBeenCalled();
    expect(deleteSnapshots).not.toHaveBeenCalled();
    expect(deleteAssets).not.toHaveBeenCalled();
  });

  it("removes the Webhook event snapshots of the project in its transaction, before deleting it", async () => {
    const db = fakeDb();

    await deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots });

    expect(deleteSnapshots).toHaveBeenCalledWith(
      { projectId: "project_1" },
      { db: expect.objectContaining({ isTransaction: true }) },
    );
    expect(deleteSnapshots.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(db.project.delete).mock.invocationCallOrder[0]!,
    );
  });

  it("frees the screenshot of every feedback once the project is deleted", async () => {
    const db = fakeDb({
      screenshots: [
        { screenshotId: "asset_1", recordingId: null, audioSegments: [] },
        { screenshotId: "asset_2", recordingId: null, audioSegments: [] },
      ],
    });

    await expect(
      deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots }),
    ).resolves.toEqual({
      id: "project_1",
    });
    expect(db.project.delete).toHaveBeenCalledWith({
      where: { id: "project_1" },
    });
    expect(deleteAssets).toHaveBeenCalledWith(["asset_1", "asset_2"]);
  });

  it("frees the file and Poster of every Video with the screenshots in one call", async () => {
    const db = fakeDb({
      screenshots: [
        { screenshotId: "asset_shot", recordingId: null, audioSegments: [] },
      ],
      videos: [
        { fileAssetId: "asset_file_1", posterAssetId: "asset_poster_1" },
        { fileAssetId: "asset_file_2", posterAssetId: null },
        { fileAssetId: null, posterAssetId: null },
      ],
    });

    await deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots });

    expect(db.video.findMany).toHaveBeenCalledWith({
      where: { projectId: "project_1" },
      select: { fileAssetId: true, posterAssetId: true },
    });
    expect(deleteAssets).toHaveBeenCalledTimes(1);
    expect(deleteAssets).toHaveBeenCalledWith([
      "asset_shot",
      "asset_file_1",
      "asset_poster_1",
      "asset_file_2",
    ]);
  });

  it("frees the Recording of every feedback with its screenshot", async () => {
    const db = fakeDb({
      screenshots: [
        {
          screenshotId: "asset_1",
          recordingId: "recording_1",
          audioSegments: [],
        },
        { screenshotId: null, recordingId: "recording_2", audioSegments: [] },
      ],
    });

    await deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots });

    expect(db.feedback.findMany).toHaveBeenCalledWith({
      where: {
        projectId: "project_1",
        OR: [
          { screenshotId: { not: null } },
          { recordingId: { not: null } },
          { audioSegments: { some: {} } },
          { joinedAudioId: { not: null } },
        ],
      },
      select: {
        screenshotId: true,
        recordingId: true,
        audioSegments: { select: { assetId: true } },
        joinedAudioId: true,
      },
    });
    expect(deleteAssets).toHaveBeenCalledWith([
      "asset_1",
      "recording_1",
      "recording_2",
    ]);
  });

  it("frees the events and every audio segment of each narrated Recording", async () => {
    const db = fakeDb({
      screenshots: [
        {
          screenshotId: "asset_1",
          recordingId: "events_1",
          audioSegments: [{ assetId: "audio_1" }, { assetId: "audio_2" }],
        },
        {
          screenshotId: null,
          recordingId: "events_2",
          audioSegments: [{ assetId: "audio_3" }],
        },
      ],
    });

    await deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots });

    expect(deleteAssets).toHaveBeenCalledWith([
      "asset_1",
      "events_1",
      "audio_1",
      "audio_2",
      "events_2",
      "audio_3",
    ]);
  });

  it("frees the joined audio of each narrated Recording, and the segments of one not joined yet", async () => {
    const db = fakeDb({
      screenshots: [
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
    });

    await deleteProject(input, { db, deleteWebhookSnapshots: deleteSnapshots });

    expect(deleteAssets).toHaveBeenCalledWith([
      "events_1",
      "joined_1",
      "events_2",
      "audio_1",
    ]);
  });
});
