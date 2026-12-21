import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { getFeedbackDetail } from "./get-feedback-detail";

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn().mockResolvedValue("https://signed.example/x"),
}));

type FakeDb = NonNullable<Parameters<typeof getFeedbackDetail>[1]>;

const baseRow = {
  createdAt: new Date("2026-11-01T00:00:00Z"),
  updatedAt: new Date("2026-11-01T00:00:00Z"),
  status: "new",
  description: "Fix this",
  clickX: null,
  clickY: null,
  selector: null,
  browserName: null,
  browserVersion: null,
  os: null,
  viewportWidth: null,
  viewportHeight: null,
  reviewer: { id: "reviewer_1", name: "Ada" },
  assignee: null,
  labels: [],
  screenshot: null,
  metadata: null,
  customMetadata: null,
  issueLink: null,
  linearIssueLink: null,
  jiraIssueLink: null,
  trelloIssueLink: null,
  rank: null,
};

const pageRow = {
  ...baseRow,
  id: "page_feedback",
  pageUrl: "https://example.com/pricing",
  videoId: null,
  video: null,
  startMs: null,
  endMs: null,
  frameX: null,
  frameY: null,
  frameWidth: null,
  frameHeight: null,
};

const videoRow = {
  ...baseRow,
  id: "video_feedback",
  pageUrl: null,
  videoId: "video_1",
  video: { title: "Launch teaser" },
  startMs: 12_000,
  endMs: 15_500,
  frameX: 0.1,
  frameY: 0.2,
  frameWidth: 0.3,
  frameHeight: 0.4,
};

function fakeDb(
  row: unknown,
  {
    project = { organizationId: "org_1" },
    membership = { id: "member_1" },
  }: {
    project?: { organizationId: string } | null;
    membership?: { id: string } | null;
  } = {},
) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: { findFirst: vi.fn().mockResolvedValue(row) },
  } as unknown as FakeDb;
}

const input = {
  projectId: "project_1",
  feedbackId: "feedback_1",
  userId: "user_1",
};

describe("getFeedbackDetail", () => {
  it("reports an unknown project as not found", async () => {
    await expect(
      getFeedbackDetail(input, fakeDb(pageRow, { project: null })),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(
      getFeedbackDetail(input, fakeDb(pageRow, { membership: null })),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("reports a Feedback outside the project as not found", async () => {
    const db = fakeDb(null);

    await expect(getFeedbackDetail(input, db)).rejects.toThrow(
      new NotFoundError("Feedback not found."),
    );
    expect(vi.mocked(db.feedback.findFirst).mock.calls[0]?.[0]?.where).toEqual({
      id: "feedback_1",
      projectId: "project_1",
    });
  });

  it("opens an Archived Feedback", async () => {
    const detail = await getFeedbackDetail(
      input,
      fakeDb({ ...pageRow, status: "archived" }),
    );

    expect(detail.status).toBe("archived");
  });

  it("signs the screenshot", async () => {
    const detail = await getFeedbackDetail(
      input,
      fakeDb({ ...pageRow, screenshot: { id: "asset_1", key: "shot.png" } }),
    );

    expect(detail.screenshotUrl).toBe("https://signed.example/x");
  });

  it("carries the frame selection of a video Feedback", async () => {
    const detail = await getFeedbackDetail(input, fakeDb(videoRow));

    expect(detail).toMatchObject({
      videoId: "video_1",
      videoTitle: "Launch teaser",
      startMs: 12_000,
      endMs: 15_500,
      frameX: 0.1,
      frameY: 0.2,
      frameWidth: 0.3,
      frameHeight: 0.4,
    });
  });

  it("carries the form of a Recording, and the removed state of a narrated one", async () => {
    const recordingColumns = {
      recordingId: "asset_1",
      recordingDurationMs: 108_000,
      recordingFormatVersion: 2,
      recordingSteps: null,
      recordingStepsVersion: null,
    };
    const removedColumns = {
      recordingId: null,
      recordingDurationMs: null,
      recordingFormatVersion: null,
      recordingSteps: null,
      recordingStepsVersion: null,
    };
    const read = (row: Record<string, unknown>) =>
      getFeedbackDetail(input, fakeDb({ ...pageRow, ...row }));

    expect(
      await read({ ...recordingColumns, recordingForm: "narrated" }),
    ).toMatchObject({
      recording: { form: "narrated", durationMs: 108_000, stepCount: null },
      narratedRecordingRemoved: false,
    });
    expect(
      await read({ ...recordingColumns, recordingForm: "automatic" }),
    ).toMatchObject({
      recording: { form: "automatic", durationMs: 108_000 },
      narratedRecordingRemoved: false,
    });
    expect(
      await read({
        ...removedColumns,
        description: "",
        recordingForm: "narrated",
        transcript: null,
      }),
    ).toMatchObject({
      recording: null,
      narratedRecordingRemoved: true,
      description: "Narrated recording",
      titleSource: "label",
    });
    expect(
      await read({ ...removedColumns, recordingForm: "automatic" }),
    ).toMatchObject({ recording: null, narratedRecordingRemoved: false });
    expect(
      await read({ ...removedColumns, recordingForm: null }),
    ).toMatchObject({ recording: null, narratedRecordingRemoved: false });
  });
});
