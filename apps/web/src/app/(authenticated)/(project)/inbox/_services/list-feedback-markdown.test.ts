import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { listFeedbackMarkdown } from "./list-feedback-markdown";

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn().mockResolvedValue("https://signed.example/x"),
}));

type FakeDb = NonNullable<Parameters<typeof listFeedbackMarkdown>[1]>;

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

function fakeDb(
  rows: unknown[],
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
    feedback: { findMany: vi.fn().mockResolvedValue(rows) },
  } as unknown as FakeDb;
}

const input = {
  projectId: "project_1",
  feedbackIds: ["a", "b"],
  userId: "user_1",
};

describe("listFeedbackMarkdown", () => {
  it("reports an unknown project as not found", async () => {
    await expect(
      listFeedbackMarkdown(input, fakeDb([], { project: null })),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(
      listFeedbackMarkdown(input, fakeDb([], { membership: null })),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("writes the selected Feedback of the project alone, in one document", async () => {
    const db = fakeDb([
      { ...pageRow, id: "a", description: "Checkout is slow" },
      { ...pageRow, id: "b", description: "Logo is blurry" },
    ]);
    const markdown = await listFeedbackMarkdown(input, db);

    expect(vi.mocked(db.feedback.findMany).mock.calls[0]?.[0]?.where).toEqual({
      id: { in: ["a", "b"] },
      projectId: "project_1",
    });
    expect(markdown.split("\n\n---\n\n")).toHaveLength(2);
    expect(markdown).toContain("Checkout is slow");
    expect(markdown).toContain("Logo is blurry");
  });
});
