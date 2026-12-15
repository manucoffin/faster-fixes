import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { countFeedbackToHandle } from "./count-feedback-to-handle";

type FakeDb = NonNullable<Parameters<typeof countFeedbackToHandle>[1]>;

type FakeFeedback = { status: string; awaitingReplySince: Date | null };

// Answers `count` by applying the where clause to an in-memory Project, so the
// test reads what each count means rather than which query was built.
function fakeDb(
  project: { organizationId: string } | null,
  membership: { id: string } | null,
  feedback: FakeFeedback[] = [],
) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: {
      count: vi.fn(
        async ({
          where,
        }: {
          where: { status?: string; awaitingReplySince?: { not: null } };
        }) =>
          feedback.filter(
            (f) =>
              (where.status === undefined || f.status === where.status) &&
              (where.awaitingReplySince === undefined ||
                f.awaitingReplySince !== null),
          ).length,
      ),
    },
  } as unknown as FakeDb;
}

const input = { projectId: "project_1", userId: "user_1" };
const since = new Date("2026-12-14T10:00:00Z");

describe("countFeedbackToHandle", () => {
  it("reports an unknown project as not found", async () => {
    await expect(
      countFeedbackToHandle(input, fakeDb(null, { id: "member_1" })),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(
      countFeedbackToHandle(input, fakeDb({ organizationId: "org_1" }, null)),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("counts the New, the Awaiting reply and the Feedback that are both", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" }, [
      { status: "new", awaitingReplySince: null },
      { status: "new", awaitingReplySince: since },
      { status: "resolved", awaitingReplySince: since },
      { status: "in_progress", awaitingReplySince: null },
    ]);

    await expect(countFeedbackToHandle(input, db)).resolves.toMatchObject({
      newCount: 2,
      awaitingReplyCount: 2,
      newAndAwaitingReplyCount: 1,
    });
  });

  it("counts an Archived Feedback Awaiting reply for the badge and for the Archive tab", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" }, [
      { status: "archived", awaitingReplySince: since },
      { status: "archived", awaitingReplySince: null },
    ]);

    await expect(countFeedbackToHandle(input, db)).resolves.toEqual({
      newCount: 0,
      awaitingReplyCount: 1,
      newAndAwaitingReplyCount: 0,
      archivedAwaitingReplyCount: 1,
    });
  });

  it("counts only the Feedback of the requested project", async () => {
    const db = fakeDb({ organizationId: "org_1" }, { id: "member_1" });

    await countFeedbackToHandle(input, db);

    for (const [args] of vi.mocked(db.feedback.count).mock.calls) {
      expect(args?.where).toMatchObject({ projectId: "project_1" });
    }
  });
});
