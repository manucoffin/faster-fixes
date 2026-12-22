import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { deleteStorageObject } from "@/server/storage/objects";
import { Prisma } from "@workspace/db/types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteFeedbackRecording } from "./delete-feedback-recording";

vi.mock("@/server/storage/objects", () => ({
  deleteStorageObject: vi.fn(),
}));

type FakeDb = NonNullable<Parameters<typeof deleteFeedbackRecording>[1]>;

type FakeFeedback = {
  id: string;
  status: string;
  description: string;
  screenshotId: string | null;
  diagnosticTrail: unknown;
  recordingId: string | null;
  recordingDurationMs: number | null;
  recordingFormatVersion: number | null;
  recordingSteps: unknown;
  recordingStepsVersion: number | null;
  recordingForm: string | null;
  recordingClientId: string | null;
  languageHint: unknown;
  joinedAudioId: string | null;
  joinedAudioContentType: string | null;
  joinedAudioDurationMs: number | null;
  audioMap: unknown;
  project: { organizationId: string };
};

type FakeAsset = { id: string; key: string };
type FakeSegment = { feedbackId: string; assetId: string };
type FakeTranscript = { feedbackId: string; state: string };

// Holds rows and applies the writes the service makes, so a test asserts the
// rows it ends up with rather than the calls that produced them.
function fakeDb({
  feedback,
  assets,
  membership,
  segments = [],
  transcripts = [],
}: {
  feedback: FakeFeedback | null;
  assets: FakeAsset[];
  membership: { user: { name: string; email: string } } | null;
  segments?: FakeSegment[];
  transcripts?: FakeTranscript[];
}) {
  const rows = {
    feedback,
    assets: [...assets],
    segments: [...segments],
    transcripts: [...transcripts],
    activityEntries: [] as Record<string, unknown>[],
  };
  const db = {
    feedback: {
      findUnique: vi.fn(async () =>
        rows.feedback
          ? {
              ...rows.feedback,
              audioSegments: rows.segments
                .filter((segment) => segment.feedbackId === rows.feedback?.id)
                .map(({ assetId }) => ({ assetId })),
            }
          : null,
      ),
      update: vi.fn(async ({ data }: { data: Partial<FakeFeedback> }) => {
        rows.feedback = { ...rows.feedback!, ...data };
        return { id: rows.feedback.id };
      }),
    },
    feedbackAudioSegment: {
      deleteMany: vi.fn(
        async ({ where }: { where: { feedbackId: string } }) => {
          rows.segments = rows.segments.filter(
            (segment) => segment.feedbackId !== where.feedbackId,
          );
        },
      ),
    },
    feedbackTranscript: {
      deleteMany: vi.fn(
        async ({ where }: { where: { feedbackId: string } }) => {
          rows.transcripts = rows.transcripts.filter(
            (transcript) => transcript.feedbackId !== where.feedbackId,
          );
        },
      ),
    },
    $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) =>
      run(db),
    ),
    asset: {
      findUnique: vi.fn(
        async ({ where }: { where: { id: string } }) =>
          rows.assets.find((asset) => asset.id === where.id) ?? null,
      ),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        rows.assets = rows.assets.filter((asset) => asset.id !== where.id);
      }),
    },
    member: { findFirst: vi.fn(async () => membership) },
    activityEntry: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        rows.activityEntries.push(data);
      }),
    },
  };
  return { db: db as unknown as FakeDb, rows };
}

const withRecording: FakeFeedback = {
  id: "feedback_1",
  status: "new",
  description: "The menu closes too early",
  screenshotId: "screenshot_1",
  diagnosticTrail: { console: [], network: [] },
  recordingId: "recording_1",
  recordingDurationMs: 12_000,
  recordingFormatVersion: 1,
  recordingSteps: { startedAt: 0, endedAt: 12_000, steps: [] },
  recordingStepsVersion: 3,
  recordingForm: "automatic",
  recordingClientId: null,
  languageHint: null,
  joinedAudioId: null,
  joinedAudioContentType: null,
  joinedAudioDurationMs: null,
  audioMap: null,
  project: { organizationId: "org_1" },
};

const assets: FakeAsset[] = [
  { id: "screenshot_1", key: "screenshots/1.png" },
  { id: "recording_1", key: "recordings/1.json.gz" },
];

const withNarratedRecording: FakeFeedback = {
  ...withRecording,
  description: "",
  recordingForm: "narrated",
  recordingClientId: "client_1",
  languageHint: { languages: ["en-US"], documentLang: "en" },
  joinedAudioId: "joined_1",
  joinedAudioContentType: "audio/webm",
  joinedAudioDurationMs: 11_500,
  audioMap: [{ offsetMs: 0, startedAt: 0, durationMs: 11_500 }],
};

const narratedAssets: FakeAsset[] = [
  ...assets,
  { id: "joined_1", key: "feedback-audio/project_1/1.webm" },
  { id: "segment_1", key: "feedback-audio/project_1/segment-1.webm" },
  { id: "other_segment", key: "feedback-audio/project_1/other.webm" },
];

// A segment left by a join that failed, and one of another Feedback.
const narratedSegments: FakeSegment[] = [
  { feedbackId: "feedback_1", assetId: "segment_1" },
  { feedbackId: "feedback_2", assetId: "other_segment" },
];

const narratedTranscripts: FakeTranscript[] = [
  { feedbackId: "feedback_1", state: "ready" },
  { feedbackId: "feedback_2", state: "ready" },
];

function setUpNarrated(feedback: FakeFeedback = withNarratedRecording) {
  return fakeDb({
    feedback,
    assets: narratedAssets,
    membership: member,
    segments: narratedSegments,
    transcripts: narratedTranscripts,
  });
}

const member = { user: { name: "Sam Lee", email: "sam@example.test" } };
const input = {
  feedbackId: "feedback_1",
  actor: { kind: "user" as const, userId: "user_1" },
};

describe("deleteFeedbackRecording", () => {
  beforeEach(() => {
    vi.mocked(deleteStorageObject).mockReset();
    vi.mocked(deleteStorageObject).mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("frees the Recording and clears it from the Feedback, leaving the rest as it was", async () => {
    const { db, rows } = fakeDb({
      feedback: withRecording,
      assets,
      membership: member,
    });

    await expect(deleteFeedbackRecording(input, db)).resolves.toEqual({
      id: "feedback_1",
    });

    expect(deleteStorageObject).toHaveBeenCalledWith({
      id: "recording_1",
      key: "recordings/1.json.gz",
    });
    expect(rows.assets).toEqual([
      { id: "screenshot_1", key: "screenshots/1.png" },
    ]);
    expect(rows.feedback).toEqual({
      ...withRecording,
      recordingId: null,
      recordingDurationMs: null,
      recordingFormatVersion: null,
      recordingSteps: Prisma.DbNull,
      recordingStepsVersion: null,
    });
  });

  it("records the removal with the Member who made it", async () => {
    const { db, rows } = fakeDb({
      feedback: withRecording,
      assets,
      membership: member,
    });

    await deleteFeedbackRecording(input, db);

    expect(rows.activityEntries).toEqual([
      expect.objectContaining({
        feedbackId: "feedback_1",
        type: "feedback.recording_removed",
        data: {},
        actorKind: "user",
        actorUserId: "user_1",
        actorName: "Sam Lee",
      }),
    ]);
  });

  it("works on an archived Feedback", async () => {
    const { db, rows } = fakeDb({
      feedback: { ...withRecording, status: "archived" },
      assets,
      membership: member,
    });

    await deleteFeedbackRecording(input, db);

    expect(rows.feedback?.recordingId).toBeNull();
    expect(rows.feedback?.status).toBe("archived");
  });

  it("still removes the Recording when storage fails", async () => {
    vi.mocked(deleteStorageObject).mockRejectedValue(new Error("S3 down"));
    const { db, rows } = fakeDb({
      feedback: withRecording,
      assets,
      membership: member,
    });

    await expect(deleteFeedbackRecording(input, db)).resolves.toEqual({
      id: "feedback_1",
    });

    expect(rows.feedback?.recordingId).toBeNull();
    expect(rows.assets.map((asset) => asset.id)).toEqual(["screenshot_1"]);
  });

  it("refuses a caller who is not a Member of the Feedback's Organization", async () => {
    const { db, rows } = fakeDb({
      feedback: withRecording,
      assets,
      membership: null,
    });

    await expect(deleteFeedbackRecording(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(rows.feedback).toEqual(withRecording);
    expect(rows.assets).toEqual(assets);
    expect(deleteStorageObject).not.toHaveBeenCalled();
  });

  it("refuses a Feedback without a Recording", async () => {
    const withoutRecording = {
      ...withRecording,
      recordingId: null,
      recordingDurationMs: null,
      recordingFormatVersion: null,
      recordingSteps: null,
      recordingStepsVersion: null,
    };
    const { db, rows } = fakeDb({
      feedback: withoutRecording,
      assets,
      membership: member,
    });

    await expect(deleteFeedbackRecording(input, db)).rejects.toThrow(
      new NotFoundError("Recording not found."),
    );
    expect(rows.feedback).toEqual(withoutRecording);
    expect(rows.assets).toEqual(assets);
    expect(rows.activityEntries).toEqual([]);
  });

  it("reports an unknown Feedback as not found", async () => {
    const { db } = fakeDb({ feedback: null, assets, membership: member });

    await expect(deleteFeedbackRecording(input, db)).rejects.toThrow(
      new NotFoundError("Feedback not found."),
    );
  });

  describe("a narrated Recording", () => {
    it("clears the Recording, its voice and its transcript, keeping the form, the identifier and the rest", async () => {
      const { db, rows } = setUpNarrated();

      await expect(deleteFeedbackRecording(input, db)).resolves.toEqual({
        id: "feedback_1",
      });

      expect(rows.feedback).toEqual({
        ...withNarratedRecording,
        recordingId: null,
        recordingDurationMs: null,
        recordingFormatVersion: null,
        recordingSteps: Prisma.DbNull,
        recordingStepsVersion: null,
        languageHint: Prisma.DbNull,
        joinedAudioId: null,
        joinedAudioContentType: null,
        joinedAudioDurationMs: null,
        audioMap: Prisma.DbNull,
      });
      expect(rows.feedback?.recordingForm).toBe("narrated");
      expect(rows.feedback?.recordingClientId).toBe("client_1");
      expect(rows.segments).toEqual([
        { feedbackId: "feedback_2", assetId: "other_segment" },
      ]);
      expect(rows.transcripts).toEqual([
        { feedbackId: "feedback_2", state: "ready" },
      ]);
    });

    it("frees the events file, the joined audio and every segment file left", async () => {
      const { db, rows } = setUpNarrated();

      await deleteFeedbackRecording(input, db);

      expect(
        vi.mocked(deleteStorageObject).mock.calls.map(([asset]) => asset.key),
      ).toEqual([
        "recordings/1.json.gz",
        "feedback-audio/project_1/1.webm",
        "feedback-audio/project_1/segment-1.webm",
      ]);
      expect(rows.assets.map((asset) => asset.id)).toEqual([
        "screenshot_1",
        "other_segment",
      ]);
    });

    it("writes the database in one transaction before freeing any file", async () => {
      const { db } = setUpNarrated();
      const order: string[] = [];
      vi.mocked(db.$transaction).mockImplementationOnce(async (run) => {
        order.push("transaction");
        return (run as (tx: unknown) => Promise<unknown>)(db);
      });
      vi.mocked(deleteStorageObject).mockImplementation(async () => {
        order.push("storage");
      });

      await deleteFeedbackRecording(input, db);

      expect(order[0]).toBe("transaction");
      expect(order.filter((step) => step === "transaction")).toHaveLength(1);
    });

    it("frees what is left when the audio was never joined", async () => {
      const { db, rows } = setUpNarrated({
        ...withNarratedRecording,
        joinedAudioId: null,
        joinedAudioContentType: null,
        joinedAudioDurationMs: null,
        audioMap: null,
      });

      await deleteFeedbackRecording(input, db);

      expect(rows.feedback?.recordingId).toBeNull();
      expect(rows.assets.map((asset) => asset.id)).toEqual([
        "screenshot_1",
        "joined_1",
        "other_segment",
      ]);
    });

    it("still removes everything when storage fails", async () => {
      vi.mocked(deleteStorageObject).mockRejectedValue(new Error("S3 down"));
      const { db, rows } = setUpNarrated();

      await expect(deleteFeedbackRecording(input, db)).resolves.toEqual({
        id: "feedback_1",
      });

      expect(rows.feedback?.joinedAudioId).toBeNull();
      expect(rows.transcripts.map((row) => row.feedbackId)).toEqual([
        "feedback_2",
      ]);
      expect(rows.assets.map((asset) => asset.id)).toEqual([
        "screenshot_1",
        "other_segment",
      ]);
    });

    it("works on an archived Feedback", async () => {
      const { db, rows } = setUpNarrated({
        ...withNarratedRecording,
        status: "archived",
      });

      await deleteFeedbackRecording(input, db);

      expect(rows.feedback?.recordingId).toBeNull();
      expect(rows.feedback?.status).toBe("archived");
    });

    it("refuses a caller who is not a Member and touches nothing", async () => {
      const { db, rows } = fakeDb({
        feedback: withNarratedRecording,
        assets: narratedAssets,
        membership: null,
        segments: narratedSegments,
        transcripts: narratedTranscripts,
      });

      await expect(deleteFeedbackRecording(input, db)).rejects.toThrow(
        new ForbiddenError("Access denied."),
      );
      expect(rows.feedback).toEqual(withNarratedRecording);
      expect(rows.segments).toEqual(narratedSegments);
      expect(rows.transcripts).toEqual(narratedTranscripts);
      expect(deleteStorageObject).not.toHaveBeenCalled();
    });

    it("answers not found once the Recording was removed", async () => {
      const { db } = setUpNarrated();
      await deleteFeedbackRecording(input, db);

      await expect(deleteFeedbackRecording(input, db)).rejects.toThrow(
        new NotFoundError("Recording not found."),
      );
    });
  });
});
