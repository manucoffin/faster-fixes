import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { listFeedback } from "./list-feedback";

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn().mockResolvedValue("https://signed.example/x"),
}));

type FakeDb = NonNullable<Parameters<typeof listFeedback>[1]>;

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
  project: { organizationId: string } | null,
  membership: { id: string } | null,
  rows: unknown[] = [videoRow, pageRow],
) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: { findMany: vi.fn().mockResolvedValue(rows) },
  } as unknown as FakeDb;
}

const input = { projectId: "project_1", userId: "user_1" };

describe("listFeedback", () => {
  it("reports an unknown project as not found", async () => {
    await expect(
      listFeedback(input, fakeDb(null, { id: "member_1" })),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(
      listFeedback(input, fakeDb({ organizationId: "org_1" }, null)),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("carries the Video, its points and the frame selection on a video Feedback", async () => {
    const [video] = await listFeedback(
      input,
      fakeDb({ organizationId: "org_1" }, { id: "member_1" }),
    );

    expect(video).toMatchObject({
      id: "video_feedback",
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

  it("carries the Labels of each Feedback with their name and colour", async () => {
    const bug = { id: "label_bug", name: "Bug", color: "red" };
    const [labelled, unlabelled] = await listFeedback(
      input,
      fakeDb({ organizationId: "org_1" }, { id: "member_1" }, [
        { ...pageRow, labels: [{ label: bug }] },
        { ...pageRow, id: "other" },
      ]),
    );

    expect(labelled?.labels).toEqual([bug]);
    expect(unlabelled?.labels).toEqual([]);
  });

  it("carries nulls for the video fields on a page Feedback", async () => {
    const [, page] = await listFeedback(
      input,
      fakeDb({ organizationId: "org_1" }, { id: "member_1" }),
    );

    expect(page).toMatchObject({
      id: "page_feedback",
      pageUrl: "https://example.com/pricing",
      videoId: null,
      videoTitle: null,
      startMs: null,
      endMs: null,
      frameX: null,
      frameY: null,
      frameWidth: null,
      frameHeight: null,
    });
  });

  it("names a narrated Recording whose note is empty, and keeps a note as is", async () => {
    const narrated = {
      ...pageRow,
      recordingForm: "narrated",
      recordingDurationMs: 108_000,
    };
    const [empty, noted] = await listFeedback(
      input,
      fakeDb({ organizationId: "org_1" }, { id: "member_1" }, [
        { ...narrated, id: "empty", description: "" },
        { ...narrated, id: "noted", description: "Checkout is slow" },
      ]),
    );

    expect(empty?.description).toBe("Narrated recording, 1 min 48 s");
    expect(noted?.description).toBe("Checkout is slow");
  });

  it("titles each Feedback from its note, its first sentence or the fallback label, and says which", async () => {
    const narrated = {
      ...pageRow,
      description: "",
      recordingForm: "narrated",
      recordingDurationMs: 108_000,
    };
    const [noted, spoken, pending] = await listFeedback(
      input,
      fakeDb({ organizationId: "org_1" }, { id: "member_1" }, [
        {
          ...narrated,
          id: "noted",
          description: "Checkout is slow",
          transcript: { firstSentence: "Look at this header." },
        },
        {
          ...narrated,
          id: "spoken",
          transcript: { firstSentence: "Look at this header." },
        },
        { ...narrated, id: "pending", transcript: { firstSentence: "" } },
      ]),
    );

    expect(noted).toMatchObject({
      description: "Checkout is slow",
      titleSource: "note",
    });
    expect(spoken).toMatchObject({
      description: "Look at this header.",
      titleSource: "firstSentence",
    });
    expect(pending).toMatchObject({
      description: "Narrated recording, 1 min 48 s",
      titleSource: "label",
    });
  });

  it("reads the stored first sentence and never the sentences", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" });
    await listFeedback(input, db);

    const findMany = vi.mocked(db.feedback.findMany);
    const include = findMany.mock.calls[0]?.[0]?.include;
    expect(include?.transcript).toEqual({ select: { firstSentence: true } });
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
    const [narrated, automatic, removed, removedAutomatic, none] =
      await listFeedback(
        input,
        fakeDb({ organizationId: "org_1" }, { id: "member_1" }, [
          {
            ...pageRow,
            id: "narrated",
            ...recordingColumns,
            recordingForm: "narrated",
          },
          {
            ...pageRow,
            id: "automatic",
            ...recordingColumns,
            recordingForm: "automatic",
          },
          {
            ...pageRow,
            id: "removed",
            description: "",
            ...removedColumns,
            recordingForm: "narrated",
            transcript: null,
          },
          {
            ...pageRow,
            id: "removed_automatic",
            ...removedColumns,
            recordingForm: "automatic",
          },
          { ...pageRow, id: "none", ...removedColumns, recordingForm: null },
        ]),
      );

    expect(narrated).toMatchObject({
      recording: { form: "narrated", durationMs: 108_000, stepCount: null },
      narratedRecordingRemoved: false,
    });
    expect(automatic).toMatchObject({
      recording: { form: "automatic", durationMs: 108_000 },
      narratedRecordingRemoved: false,
    });
    expect(removed).toMatchObject({
      recording: null,
      narratedRecordingRemoved: true,
      description: "Narrated recording",
      titleSource: "label",
    });
    expect(removedAutomatic).toMatchObject({
      recording: null,
      narratedRecordingRemoved: false,
    });
    expect(none).toMatchObject({
      recording: null,
      narratedRecordingRemoved: false,
    });
  });
});
