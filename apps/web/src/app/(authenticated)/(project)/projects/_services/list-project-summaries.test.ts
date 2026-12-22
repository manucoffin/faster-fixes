import { ForbiddenError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { listProjectSummaries } from "./list-project-summaries";

type FakeDb = NonNullable<Parameters<typeof listProjectSummaries>[1]>;

type FakeProject = {
  id: string;
  organizationId: string;
  name: string;
  domain: string;
  createdAt: Date;
};

type FakeFeedback = {
  projectId: string;
  status: string;
  createdAt: Date;
  awaitingReplySince: Date | null;
};

const day = (n: number) => new Date(Date.UTC(2026, 11, n));

function project(id: string, overrides: Partial<FakeProject> = {}) {
  return {
    id,
    organizationId: "org_1",
    name: `Project ${id}`,
    domain: `${id}.example.com`,
    createdAt: day(1),
    ...overrides,
  };
}

function feedback(
  projectId: string,
  status: string,
  overrides: Partial<FakeFeedback> = {},
) {
  return {
    projectId,
    status,
    createdAt: day(2),
    awaitingReplySince: null,
    ...overrides,
  };
}

// Answers the reads from in-memory rows, applying the where clauses and the
// grouping, so the tests read what each count means.
function fakeDb({
  membership = { id: "member_1" },
  projects = [],
  feedbacks = [],
}: {
  membership?: { id: string } | null;
  projects?: FakeProject[];
  feedbacks?: FakeFeedback[];
}) {
  return {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    project: {
      findMany: vi.fn(
        async ({ where }: { where: { organizationId: string } }) =>
          projects
            .filter((p) => p.organizationId === where.organizationId)
            .map(({ id, name, domain, createdAt }) => ({
              id,
              name,
              domain,
              createdAt,
            })),
      ),
    },
    feedback: {
      groupBy: vi.fn(
        async ({ where }: { where: { projectId: { in: string[] } } }) => {
          const groups = new Map<string, FakeFeedback[]>();
          for (const row of feedbacks) {
            if (!where.projectId.in.includes(row.projectId)) continue;
            const key = `${row.projectId}:${row.status}`;
            groups.set(key, [...(groups.get(key) ?? []), row]);
          }
          return [...groups.values()].map((rows) => ({
            projectId: rows[0]?.projectId,
            status: rows[0]?.status,
            _count: {
              _all: rows.length,
              awaitingReplySince: rows.filter((r) => r.awaitingReplySince)
                .length,
            },
            _max: {
              createdAt: new Date(
                Math.max(...rows.map((r) => r.createdAt.getTime())),
              ),
            },
          }));
        },
      ),
    },
  } as unknown as FakeDb;
}

const input = { organizationId: "org_1", userId: "user_1" };

describe("listProjectSummaries", () => {
  it("refuses a caller who is not a member of the organization", async () => {
    const db = fakeDb({ membership: null, projects: [project("a")] });

    await expect(listProjectSummaries(input, db)).rejects.toThrow(
      new ForbiddenError("You do not have access to this organization."),
    );
    expect(db.project.findMany).not.toHaveBeenCalled();
  });

  it("counts the Feedback of each project by Status", async () => {
    const db = fakeDb({
      projects: [project("a"), project("b")],
      feedbacks: [
        feedback("a", "new", { createdAt: day(5) }),
        feedback("a", "new"),
        feedback("a", "in_progress", { awaitingReplySince: day(3) }),
        feedback("a", "resolved"),
        feedback("b", "resolved"),
      ],
    });

    await expect(listProjectSummaries(input, db)).resolves.toEqual([
      {
        id: "a",
        name: "Project a",
        domain: "a.example.com",
        newCount: 2,
        inProgressCount: 1,
        resolvedCount: 1,
        awaitingReplyCount: 1,
        lastFeedbackAt: day(5),
      },
      {
        id: "b",
        name: "Project b",
        domain: "b.example.com",
        newCount: 0,
        inProgressCount: 0,
        resolvedCount: 1,
        awaitingReplyCount: 0,
        lastFeedbackAt: day(2),
      },
    ]);
  });

  it("counts an Archived Feedback only when it is Awaiting reply", async () => {
    const db = fakeDb({
      projects: [project("a")],
      feedbacks: [
        feedback("a", "archived", { createdAt: day(9) }),
        feedback("a", "archived", { awaitingReplySince: day(3) }),
      ],
    });

    await expect(listProjectSummaries(input, db)).resolves.toMatchObject([
      {
        newCount: 0,
        inProgressCount: 0,
        resolvedCount: 0,
        awaitingReplyCount: 1,
        lastFeedbackAt: day(9),
      },
    ]);
  });

  it("lists a project without Feedback, with zero counts and no last Feedback", async () => {
    const db = fakeDb({ projects: [project("a")] });

    await expect(listProjectSummaries(input, db)).resolves.toMatchObject([
      {
        id: "a",
        newCount: 0,
        inProgressCount: 0,
        resolvedCount: 0,
        awaitingReplyCount: 0,
        lastFeedbackAt: null,
      },
    ]);
  });

  it("orders by last Feedback, or by creation for a project without any", async () => {
    const db = fakeDb({
      projects: [
        project("quiet", { createdAt: day(1) }),
        project("fresh", { createdAt: day(6) }),
        project("active", { createdAt: day(1) }),
      ],
      feedbacks: [
        feedback("quiet", "new", { createdAt: day(3) }),
        feedback("active", "resolved", { createdAt: day(8) }),
      ],
    });

    const summaries = await listProjectSummaries(input, db);

    expect(summaries.map(({ id }) => id)).toEqual(["active", "fresh", "quiet"]);
  });

  it("leaves out the projects of another organization", async () => {
    const db = fakeDb({
      projects: [project("a"), project("b", { organizationId: "org_2" })],
      feedbacks: [feedback("b", "new")],
    });

    const summaries = await listProjectSummaries(input, db);

    expect(summaries.map(({ id }) => id)).toEqual(["a"]);
  });
});
