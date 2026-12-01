import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { deleteAssets } from "@/server/storage/delete-assets";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteFeedbacks } from "./delete-feedbacks";

vi.mock("@/server/storage/delete-assets", () => ({
  deleteAssets: vi.fn().mockResolvedValue(undefined),
}));

type FakeDb = NonNullable<Parameters<typeof deleteFeedbacks>[1]>;

type FakeState = {
  project: { organizationId: string } | null;
  membership: { id: string } | null;
  candidates?: Array<{
    screenshotId: string | null;
    recordingId: string | null;
    audioSegments: Array<{ assetId: string }>;
    joinedAudioId?: string | null;
  }>;
  deletedCount?: number;
  orphanedAssets?: Array<{ id: string }>;
};

function fakeDb({
  project,
  membership,
  candidates = [],
  deletedCount = candidates.length,
  orphanedAssets = [],
}: FakeState) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: {
      findMany: vi
        .fn()
        .mockResolvedValue(
          candidates.map((row) => ({ joinedAudioId: null, ...row })),
        ),
      deleteMany: vi.fn().mockResolvedValue({ count: deletedCount }),
    },
    asset: { findMany: vi.fn().mockResolvedValue(orphanedAssets) },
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
  status: "closed",
};

describe("deleteFeedbacks", () => {
  beforeEach(() => {
    vi.mocked(deleteAssets).mockClear();
  });

  it("reports an unknown project as not found", async () => {
    const db = fakeDb({ project: null, membership: null });

    await expect(deleteFeedbacks(input, db)).rejects.toThrow(
      new NotFoundError("Project not found."),
    );
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    const db = fakeDb({ project, membership: null });

    await expect(deleteFeedbacks(input, db)).rejects.toThrow(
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

    await expect(deleteFeedbacks(input, db)).resolves.toEqual({
      deleted: 2,
      requested: 3,
    });
    expect(db.feedback.findMany).toHaveBeenCalledWith({
      where: scopedWhere,
      select: {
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

  it("counts a repeated id once", async () => {
    const db = fakeDb({ project, membership: member });

    await expect(
      deleteFeedbacks(
        { ...input, feedbackIds: ["feedback_1", "feedback_1"] },
        db,
      ),
    ).resolves.toEqual({ deleted: 0, requested: 1 });
  });

  it("deletes nothing when no id is still archived in the project", async () => {
    const db = fakeDb({ project, membership: member });

    await expect(deleteFeedbacks(input, db)).resolves.toEqual({
      deleted: 0,
      requested: 3,
    });
    expect(db.feedback.deleteMany).not.toHaveBeenCalled();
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

    await deleteFeedbacks(input, db);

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

    await deleteFeedbacks(input, db);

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

    await deleteFeedbacks(input, db);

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
});
