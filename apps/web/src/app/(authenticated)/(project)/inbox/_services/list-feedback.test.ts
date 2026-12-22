import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { listFeedback } from "./list-feedback";

type FakeDb = NonNullable<Parameters<typeof listFeedback>[1]>;

const baseRow = {
  createdAt: new Date("2026-11-01T00:00:00Z"),
  updatedAt: new Date("2026-11-01T00:00:00Z"),
  status: "new",
  description: "Fix this",
  reviewer: { name: "Ada" },
  assignee: null,
  labels: [],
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
};

const videoRow = {
  ...baseRow,
  id: "video_feedback",
  pageUrl: null,
  videoId: "video_1",
  video: { title: "Launch teaser" },
  startMs: 12_000,
  endMs: 15_500,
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

  it("carries the Video and its points on a video Feedback", async () => {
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

  it("leaves the Archived Feedback to the Archive", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" });
    await listFeedback(input, db);

    const query = vi.mocked(db.feedback.findMany).mock.calls[0]?.[0];
    expect(query?.where).toEqual({
      projectId: "project_1",
      status: { not: "archived" },
    });
  });

  it("never loads the columns only the detail panel shows", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" });
    await listFeedback(input, db);

    const query = vi.mocked(db.feedback.findMany).mock.calls[0]?.[0];
    expect(query?.include).toBeUndefined();
    expect(query?.select).toMatchObject({
      id: true,
      transcript: { select: { firstSentence: true } },
    });
    for (const column of [
      "diagnosticTrail",
      "recordingSteps",
      "audioMap",
      "metadata",
      "customMetadata",
      "screenshot",
    ]) {
      expect(query?.select).not.toHaveProperty(column);
    }
  });

  it("carries the duration of a narrated Recording only while it is stored", async () => {
    const stored = {
      recordingId: "asset_1",
      recordingDurationMs: 108_000,
      recordingFormatVersion: 2,
    };
    const removed = {
      recordingId: null,
      recordingDurationMs: null,
      recordingFormatVersion: null,
    };
    const items = await listFeedback(
      input,
      fakeDb({ organizationId: "org_1" }, { id: "member_1" }, [
        { ...pageRow, id: "narrated", ...stored, recordingForm: "narrated" },
        { ...pageRow, id: "automatic", ...stored, recordingForm: "automatic" },
        { ...pageRow, id: "removed", ...removed, recordingForm: "narrated" },
        { ...pageRow, id: "none", ...removed, recordingForm: null },
      ]),
    );

    expect(items.map((f) => [f.id, f.narratedDurationMs])).toEqual([
      ["narrated", 108_000],
      ["automatic", null],
      ["removed", null],
      ["none", null],
    ]);
  });
});
