import { inMemoryStatusConvergence } from "@/app/_domains/integration/_services/_in-memory-status-convergence";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { updateFeedbacksStatus } from "./update-feedbacks-status";

type FakeDb = NonNullable<Parameters<typeof updateFeedbacksStatus>[1]>;

function fakeDb(
  project: { organizationId: string } | null,
  membership: { id: string } | null,
  targets: Array<{ id: string }> = [],
) {
  return {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    feedback: {
      findMany: vi.fn().mockResolvedValue(targets),
    },
  } as unknown as FakeDb;
}

const project = { organizationId: "org_1" };
const member = { id: "member_1" };

const input = {
  projectId: "project_1",
  feedbackIds: ["feedback_1", "feedback_foreign"],
  status: "resolved" as const,
  actor: { kind: "user" as const, userId: "user_1" },
};

describe("updateFeedbacksStatus", () => {
  it("reports an unknown project as not found", async () => {
    await expect(
      updateFeedbacksStatus(input, fakeDb(null, null)),
    ).rejects.toThrow(new NotFoundError("Project not found."));
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    const convergence = inMemoryStatusConvergence({ feedback_1: "new" });

    await expect(
      updateFeedbacksStatus(input, fakeDb(project, null), convergence),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
    expect(convergence.statuses.get("feedback_1")).toBe("new");
    expect(convergence.events).toEqual([]);
  });

  it("updates only feedback of the project and announces each one", async () => {
    const db = fakeDb(project, member, [{ id: "feedback_1" }]);
    const convergence = inMemoryStatusConvergence({
      feedback_1: "new",
      feedback_foreign: "new",
    });

    await expect(
      updateFeedbacksStatus(input, db, convergence),
    ).resolves.toEqual({ count: 1 });
    expect(db.feedback.findMany).toHaveBeenCalledWith({
      where: { id: { in: input.feedbackIds }, projectId: "project_1" },
      select: { id: true },
    });
    expect(Object.fromEntries(convergence.statuses)).toEqual({
      feedback_1: "resolved",
      feedback_foreign: "new",
    });
    expect(convergence.events).toEqual([
      {
        feedbackId: "feedback_1",
        newStatus: "resolved",
        previousStatus: "new",
        actor: "user",
        changedBy: { kind: "user", userId: "user_1", name: "user_1" },
      },
    ]);
  });

  it("changes nothing and announces nothing when no id belongs to the project", async () => {
    const convergence = inMemoryStatusConvergence({ feedback_foreign: "new" });

    await expect(
      updateFeedbacksStatus(input, fakeDb(project, member), convergence),
    ).resolves.toEqual({ count: 0 });
    expect(convergence.statuses.get("feedback_foreign")).toBe("new");
    expect(convergence.events).toEqual([]);
  });
});
