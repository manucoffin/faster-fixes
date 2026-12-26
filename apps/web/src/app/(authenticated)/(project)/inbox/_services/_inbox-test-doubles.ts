import { vi } from "vitest";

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

export const pageRow = {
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

export const videoRow = {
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

export const project = { organizationId: "org_1" };
export const member = { id: "member_1" };

/** What an inbox read or bulk change queries first: Project, Member, Feedback. */
export function fakeInboxDb<TDb>(
  project: { organizationId: string } | null,
  member: { id: string } | null,
  rows: unknown[] = [],
): TDb {
  const db = {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(member) },
    feedback: {
      findFirst: vi.fn().mockResolvedValue(rows[0] ?? null),
      findMany: vi.fn().mockResolvedValue(rows),
    },
  };
  return db as typeof db & TDb;
}
