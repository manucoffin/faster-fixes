import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import { updateFeedbackAssignee } from "./update-feedback-assignee";

type FakeDb = NonNullable<Parameters<typeof updateFeedbackAssignee>[1]>;

type StoredFeedback = {
  assigneeId: string | null;
  assignee: AssigneeRow | null;
  project: { organizationId: string };
};
type AssigneeRow = { userId: string; user: { name: string; email: string } };

function fakeDb(feedback: StoredFeedback | null, members: Array<unknown>) {
  const findFirst = vi.fn();
  members.forEach((member) => findFirst.mockResolvedValueOnce(member));

  const db = {
    feedback: {
      findUnique: vi.fn().mockResolvedValue(feedback),
      update: vi.fn().mockResolvedValue({ id: "feedback_1" }),
    },
    member: { findFirst },
    activityEntry: { create: vi.fn() },
    $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(db)),
  };
  return db as unknown as FakeDb & {
    feedback: { update: ReturnType<typeof vi.fn> };
    activityEntry: { create: ReturnType<typeof vi.fn> };
  };
}

const alex: AssigneeRow = {
  userId: "user_2",
  user: { name: "Alex Martin", email: "alex@example.test" },
};
const robin: AssigneeRow = {
  userId: "user_3",
  user: { name: "", email: "robin@example.test" },
};
const feedback: StoredFeedback = {
  assigneeId: null,
  assignee: null,
  project: { organizationId: "org_1" },
};
const caller = { user: { name: "Sam Lee", email: "sam@example.test" } };
const input = {
  feedbackId: "feedback_1",
  assigneeId: "member_2" as string | null,
  actor: { kind: "user" as const, userId: "user_1" },
};

describe("updateFeedbackAssignee", () => {
  it("reports an unknown feedback as not found", async () => {
    await expect(
      updateFeedbackAssignee(input, fakeDb(null, [])),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a caller who is not a member of the project's organization", async () => {
    await expect(
      updateFeedbackAssignee(input, fakeDb(feedback, [null])),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("reports an assignee outside the organization as not found", async () => {
    await expect(
      updateFeedbackAssignee(input, fakeDb(feedback, [caller, null])),
    ).rejects.toThrow(new NotFoundError("Member not found."));
  });

  it("assigns the feedback to a member of the same organization", async () => {
    const db = fakeDb(feedback, [caller, alex]);

    await expect(updateFeedbackAssignee(input, db)).resolves.toEqual({
      id: "feedback_1",
    });
    expect(db.feedback.update).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      data: { assigneeId: "member_2" },
    });
  });

  it("clears the assignee without looking up a member", async () => {
    const db = fakeDb({ ...feedback, assigneeId: "member_2", assignee: alex }, [
      caller,
    ]);

    await expect(
      updateFeedbackAssignee({ ...input, assigneeId: null }, db),
    ).resolves.toEqual({ id: "feedback_1" });
    expect(db.member.findFirst).toHaveBeenCalledTimes(1);
  });

  it("records the assignment with the Member who made it", async () => {
    const db = fakeDb(feedback, [caller, alex]);

    await updateFeedbackAssignee(input, db);

    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: "feedback_1",
        type: "feedback.assignee_changed",
        data: {
          previousAssignee: null,
          newAssignee: { id: "user_2", name: "Alex Martin" },
        },
        actorKind: "user",
        actorUserId: "user_1",
        actorName: "Sam Lee",
      }),
    });
  });

  it("records the previous and new assignee of a reassignment", async () => {
    const db = fakeDb(
      { ...feedback, assigneeId: "member_3", assignee: robin },
      [caller, alex],
    );

    await updateFeedbackAssignee(input, db);

    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        data: {
          // A Member with no name is cited by their email.
          previousAssignee: { id: "user_3", name: "robin@example.test" },
          newAssignee: { id: "user_2", name: "Alex Martin" },
        },
      }),
    });
  });

  it("records clearing the assignee", async () => {
    const db = fakeDb({ ...feedback, assigneeId: "member_2", assignee: alex }, [
      caller,
    ]);

    await updateFeedbackAssignee({ ...input, assigneeId: null }, db);

    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        data: {
          previousAssignee: { id: "user_2", name: "Alex Martin" },
          newAssignee: null,
        },
      }),
    });
  });

  it("writes nothing when the Member is already assigned", async () => {
    const db = fakeDb({ ...feedback, assigneeId: "member_2", assignee: alex }, [
      caller,
    ]);

    await expect(updateFeedbackAssignee(input, db)).resolves.toEqual({
      id: "feedback_1",
    });
    expect(db.feedback.update).not.toHaveBeenCalled();
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });
});
