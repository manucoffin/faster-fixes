import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import {
  AssigneeNotFoundError,
  LabelNotFoundError,
  TooManyLabelsError,
} from "../_helpers/triage-refusal";
import { updateFeedbackTriage as runFeedbackTriage } from "./update-feedback-triage";

type FakeDb = NonNullable<Parameters<typeof runFeedbackTriage>[1]>;
type Announcement = Parameters<
  NonNullable<Parameters<typeof runFeedbackTriage>[2]>
>[0];

/** The service with the fake's event sender, so no test reaches Inngest. */
function updateFeedbackTriage(
  input: Parameters<typeof runFeedbackTriage>[0],
  db: ReturnType<typeof fakeDb>,
) {
  return runFeedbackTriage(input, db, db.announce);
}

type AssigneeRow = { userId: string; user: { name: string; email: string } };
type StoredFeedback = {
  assigneeId: string | null;
  assignee: AssigneeRow | null;
  priority: number | null;
  dueDate: Date | null;
  labels: { label: LabelRow }[];
  project: { organizationId: string };
};
type LabelRow = { id: string; name: string };

/**
 * `members` answers the lookups of `member.findFirst` in order: the caller's
 * membership first for a Member, then the assignee.
 */
function fakeDb(
  feedback: StoredFeedback | null,
  members: unknown[],
  {
    coveredFeedback = feedback,
    organizationLabels = [],
    isAwaitingReply = true,
    announce = vi.fn((_: Announcement) => Promise.resolve()),
  }: {
    coveredFeedback?: StoredFeedback | null;
    organizationLabels?: LabelRow[];
    isAwaitingReply?: boolean;
    announce?: (announcement: Announcement) => Promise<unknown>;
  } = {},
) {
  const findFirst = vi.fn();
  members.forEach((member) => findFirst.mockResolvedValueOnce(member));

  const db = {
    agentToken: {
      findUnique: vi.fn().mockResolvedValue({ name: "Release bot" }),
    },
    feedback: {
      findUnique: vi.fn().mockResolvedValue(feedback),
      findFirst: vi.fn().mockResolvedValue(coveredFeedback),
      update: vi.fn().mockResolvedValue({ id: "feedback_1" }),
      updateMany: vi.fn().mockResolvedValue({ count: isAwaitingReply ? 1 : 0 }),
    },
    member: { findFirst },
    // The Organization's Labels: an id outside them is never found.
    label: {
      findMany: vi.fn(({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(
          organizationLabels.filter((label) => where.id.in.includes(label.id)),
        ),
      ),
    },
    activityEntry: { create: vi.fn() },
    $transaction: vi.fn((run: (tx: unknown) => Promise<unknown>) => run(db)),
  };
  return Object.assign(db as unknown as FakeDb, { announce }) as FakeDb & {
    announce: ReturnType<
      typeof vi.fn<(announcement: Announcement) => Promise<unknown>>
    >;
    feedback: {
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    member: { findFirst: ReturnType<typeof vi.fn> };
    label: { findMany: ReturnType<typeof vi.fn> };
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
  priority: null,
  dueDate: null,
  labels: [],
  project: { organizationId: "org_1" },
};
const caller = {
  role: "member",
  user: { name: "Sam Lee", email: "sam@example.test" },
};
const byMember = {
  feedbackId: "feedback_1",
  assigneeId: "member_2" as string | null | undefined,
  actor: { kind: "user" as const, userId: "user_1" },
};
const byToken = {
  feedbackId: "feedback_1",
  assigneeId: "member_2" as string | null | undefined,
  actor: { kind: "api" as const, apiTokenId: "token_1" },
  projectIds: ["project_1"],
};

describe("updateFeedbackTriage", () => {
  it("reports an unknown Feedback as not found", async () => {
    await expect(
      updateFeedbackTriage(byMember, fakeDb(null, [])),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("refuses a User who is not a Member of the Feedback's Organization", async () => {
    await expect(
      updateFeedbackTriage(byMember, fakeDb(feedback, [null])),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it("reports a Feedback outside the token's Projects as not found", async () => {
    const db = fakeDb(feedback, [], { coveredFeedback: null });

    await expect(updateFeedbackTriage(byToken, db)).rejects.toThrow(
      new NotFoundError("Feedback not found."),
    );
    expect(db.feedback.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "feedback_1", projectId: { in: ["project_1"] } },
      }),
    );
  });

  it("refuses an assignee who is no Member of the Organization and writes nothing", async () => {
    const db = fakeDb(feedback, [caller, null]);

    await expect(updateFeedbackTriage(byMember, db)).rejects.toThrow(
      AssigneeNotFoundError,
    );
    expect(db.member.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: "member_2", organizationId: "org_1" },
      }),
    );
    expect(db.feedback.update).not.toHaveBeenCalled();
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });

  it("assigns the Feedback to a Member of its Organization", async () => {
    const db = fakeDb(feedback, [caller, alex]);

    await expect(updateFeedbackTriage(byMember, db)).resolves.toEqual({
      id: "feedback_1",
    });
    expect(db.feedback.update).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      data: { assigneeId: "member_2" },
    });
  });

  it("records the assignment with the Member who made it", async () => {
    const db = fakeDb(feedback, [caller, alex]);

    await updateFeedbackTriage(byMember, db);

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

  it("records an assignment by an API token under the token's name", async () => {
    const db = fakeDb(feedback, [alex]);

    await updateFeedbackTriage(byToken, db);

    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "feedback.assignee_changed",
        actorKind: "api",
        actorTokenId: "token_1",
        actorUserId: null,
        actorName: "Release bot",
      }),
    });
  });

  it("records the previous and new assignee of a reassignment", async () => {
    const db = fakeDb(
      { ...feedback, assigneeId: "member_3", assignee: robin },
      [caller, alex],
    );

    await updateFeedbackTriage(byMember, db);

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

  it("clears the assignee without looking up a Member, and records it", async () => {
    const db = fakeDb({ ...feedback, assigneeId: "member_2", assignee: alex }, [
      caller,
    ]);

    await updateFeedbackTriage({ ...byMember, assigneeId: null }, db);

    expect(db.member.findFirst).toHaveBeenCalledTimes(1);
    expect(db.feedback.update).toHaveBeenCalledWith({
      where: { id: "feedback_1" },
      data: { assigneeId: null },
    });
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

    await expect(updateFeedbackTriage(byMember, db)).resolves.toEqual({
      id: "feedback_1",
    });
    expect(db.feedback.update).not.toHaveBeenCalled();
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });

  it("writes nothing when no triage field is given", async () => {
    const db = fakeDb(feedback, [caller]);

    await updateFeedbackTriage({ ...byMember, assigneeId: undefined }, db);

    expect(db.feedback.update).not.toHaveBeenCalled();
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });

  describe("Priority", () => {
    const setPriority = (
      priority: "urgent" | "high" | "medium" | "low" | null,
    ) => ({ ...byMember, assigneeId: undefined, priority });

    it("stores the Priority as its ordered number", async () => {
      const db = fakeDb(feedback, [caller]);

      await updateFeedbackTriage(setPriority("high"), db);

      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: { priority: 3 },
      });
    });

    it("records the change with the previous and new Priority, by their words", async () => {
      const db = fakeDb({ ...feedback, priority: 3 }, [caller]);

      await updateFeedbackTriage(setPriority("low"), db);

      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: "feedback_1",
          type: "feedback.priority_changed",
          data: { previousPriority: "high", newPriority: "low" },
          actorKind: "user",
          actorName: "Sam Lee",
        }),
      });
    });

    it("removes the Priority with null, and records it", async () => {
      const db = fakeDb({ ...feedback, priority: 4 }, [caller]);

      await updateFeedbackTriage(setPriority(null), db);

      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: { priority: null },
      });
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          data: { previousPriority: "urgent", newPriority: null },
        }),
      });
    });

    it("writes nothing when the Feedback already has the Priority", async () => {
      const db = fakeDb({ ...feedback, priority: 2 }, [caller]);

      await updateFeedbackTriage(setPriority("medium"), db);

      expect(db.feedback.update).not.toHaveBeenCalled();
      expect(db.activityEntry.create).not.toHaveBeenCalled();
    });

    it("writes nothing when a Feedback with no Priority is given none", async () => {
      const db = fakeDb(feedback, [caller]);

      await updateFeedbackTriage(setPriority(null), db);

      expect(db.feedback.update).not.toHaveBeenCalled();
    });

    it("writes the assignee and the Priority together, one entry each, in one transaction", async () => {
      const db = fakeDb(feedback, [caller, alex]);

      await updateFeedbackTriage({ ...byMember, priority: "urgent" }, db);

      expect(db.$transaction).toHaveBeenCalledTimes(1);
      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: { assigneeId: "member_2", priority: 4 },
      });
      expect(
        db.activityEntry.create.mock.calls.map(
          (call) => (call[0] as { data: { type: string } }).data.type,
        ),
      ).toEqual(["feedback.assignee_changed", "feedback.priority_changed"]);
    });

    it("sets no Priority when the assignee beside it is refused", async () => {
      const db = fakeDb(feedback, [caller, null]);

      await expect(
        updateFeedbackTriage({ ...byMember, priority: "high" }, db),
      ).rejects.toThrow(AssigneeNotFoundError);
      expect(db.feedback.update).not.toHaveBeenCalled();
      expect(db.activityEntry.create).not.toHaveBeenCalled();
    });
  });

  describe("due date", () => {
    const setDueDate = (dueDate: string | null) => ({
      ...byMember,
      assigneeId: undefined,
      dueDate,
    });
    const stored = (day: string) => new Date(`${day}T00:00:00.000Z`);

    it("stores the calendar date as midnight UTC, whatever the server's time zone", async () => {
      const db = fakeDb(feedback, [caller]);

      await updateFeedbackTriage(setDueDate("2026-12-18"), db);

      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: { dueDate: stored("2026-12-18") },
      });
    });

    it("records the change with the previous and new dates as YYYY-MM-DD", async () => {
      const db = fakeDb({ ...feedback, dueDate: stored("2026-12-11") }, [
        caller,
      ]);

      await updateFeedbackTriage(setDueDate("2026-12-18"), db);

      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: "feedback_1",
          type: "feedback.due_date_changed",
          data: { previousDueDate: "2026-12-11", newDueDate: "2026-12-18" },
          actorKind: "user",
          actorName: "Sam Lee",
        }),
      });
    });

    it("accepts a date in the past", async () => {
      const db = fakeDb(feedback, [caller]);

      await updateFeedbackTriage(setDueDate("2020-01-31"), db);

      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: { dueDate: stored("2020-01-31") },
      });
    });

    it("removes the due date with null, and records it", async () => {
      const db = fakeDb({ ...feedback, dueDate: stored("2026-12-11") }, [
        caller,
      ]);

      await updateFeedbackTriage(setDueDate(null), db);

      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: { dueDate: null },
      });
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          data: { previousDueDate: "2026-12-11", newDueDate: null },
        }),
      });
    });

    it("writes nothing when the Feedback already has the due date", async () => {
      const db = fakeDb({ ...feedback, dueDate: stored("2026-12-18") }, [
        caller,
      ]);

      await updateFeedbackTriage(setDueDate("2026-12-18"), db);

      expect(db.feedback.update).not.toHaveBeenCalled();
      expect(db.activityEntry.create).not.toHaveBeenCalled();
    });

    it("writes the Priority and the due date together, one entry each, in one transaction", async () => {
      const db = fakeDb(feedback, [caller]);

      await updateFeedbackTriage(
        { ...setDueDate("2026-12-18"), priority: "high" },
        db,
      );

      expect(db.$transaction).toHaveBeenCalledTimes(1);
      expect(
        db.activityEntry.create.mock.calls.map(
          (call) => (call[0] as { data: { type: string } }).data.type,
        ),
      ).toEqual(["feedback.priority_changed", "feedback.due_date_changed"]);
    });

    it("sets no due date when the assignee beside it is refused", async () => {
      const db = fakeDb(feedback, [caller, null]);

      await expect(
        updateFeedbackTriage({ ...byMember, dueDate: "2026-12-18" }, db),
      ).rejects.toThrow(AssigneeNotFoundError);
      expect(db.feedback.update).not.toHaveBeenCalled();
    });
  });

  describe("Labels", () => {
    const bug = { id: "label_bug", name: "Bug" };
    const checkout = { id: "label_checkout", name: "Checkout" };
    const copy = { id: "label_copy", name: "Copy" };
    const organizationLabels = [bug, checkout, copy];
    const carrying = (...labels: LabelRow[]) => ({
      ...feedback,
      labels: labels.map((label) => ({ label })),
    });
    const setLabels = (labelIds: string[]) => ({
      ...byMember,
      assigneeId: undefined,
      labelIds,
    });
    const now = expect.any(Date) as unknown as Date;

    it("puts the Labels on the Feedback, moves its updatedAt and records them added", async () => {
      const db = fakeDb(feedback, [caller], { organizationLabels });

      await updateFeedbackTriage(
        setLabels(["label_checkout", "label_bug"]),
        db,
      );

      expect(db.label.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: { in: ["label_checkout", "label_bug"] },
            organizationId: "org_1",
          },
        }),
      );
      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: {
          labels: {
            deleteMany: { labelId: { in: [] } },
            create: [{ labelId: "label_bug" }, { labelId: "label_checkout" }],
          },
          updatedAt: now,
        },
      });
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          feedbackId: "feedback_1",
          type: "feedback.labels_changed",
          data: { added: [bug, checkout], removed: [] },
          actorKind: "user",
          actorName: "Sam Lee",
        }),
      });
    });

    it("replaces the whole list, recording what was added and what was removed", async () => {
      const db = fakeDb(carrying(bug, copy), [caller], { organizationLabels });

      await updateFeedbackTriage(
        setLabels(["label_bug", "label_checkout"]),
        db,
      );

      expect(db.feedback.update).toHaveBeenCalledWith({
        where: { id: "feedback_1" },
        data: {
          labels: {
            deleteMany: { labelId: { in: ["label_copy"] } },
            create: [{ labelId: "label_checkout" }],
          },
          updatedAt: now,
        },
      });
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          data: { added: [checkout], removed: [copy] },
        }),
      });
    });

    it("removes every Label with an empty list, without looking any up", async () => {
      const db = fakeDb(carrying(bug), [caller], { organizationLabels });

      await updateFeedbackTriage(setLabels([]), db);

      expect(db.label.findMany).not.toHaveBeenCalled();
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          data: { added: [], removed: [bug] },
        }),
      });
    });

    it("reads the list as a set: a repeated id counts once", async () => {
      const db = fakeDb(feedback, [caller], { organizationLabels });

      await updateFeedbackTriage(
        setLabels(["label_bug", "label_bug", "label_bug"]),
        db,
      );

      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          data: { added: [bug], removed: [] },
        }),
      });
    });

    it("writes nothing for the set the Feedback already carries, in any order", async () => {
      const db = fakeDb(carrying(bug, checkout), [caller], {
        organizationLabels,
      });

      await updateFeedbackTriage(
        setLabels(["label_checkout", "label_bug", "label_checkout"]),
        db,
      );

      expect(db.feedback.update).not.toHaveBeenCalled();
      expect(db.activityEntry.create).not.toHaveBeenCalled();
    });

    it("refuses a Label of another Organization, designating its place, and writes nothing", async () => {
      const db = fakeDb(feedback, [caller], { organizationLabels });

      const refusal = updateFeedbackTriage(
        { ...setLabels(["label_bug", "label_elsewhere"]), priority: "high" },
        db,
      );

      await expect(refusal).rejects.toThrow(LabelNotFoundError);
      await expect(refusal).rejects.toMatchObject({
        reason: "label_not_found",
        index: 1,
      });
      expect(db.feedback.update).not.toHaveBeenCalled();
      expect(db.activityEntry.create).not.toHaveBeenCalled();
    });

    it("refuses an eleventh Label and writes nothing", async () => {
      const db = fakeDb(feedback, [caller], { organizationLabels });
      const eleven = Array.from({ length: 11 }, (_, i) => `label_${i}`);

      await expect(updateFeedbackTriage(setLabels(eleven), db)).rejects.toThrow(
        TooManyLabelsError,
      );
      expect(db.label.findMany).not.toHaveBeenCalled();
      expect(db.feedback.update).not.toHaveBeenCalled();
    });

    it("accepts ten Labels given with repeats", async () => {
      const ten = Array.from({ length: 10 }, (_, i) => ({
        id: `label_${i}`,
        name: `Label ${i}`,
      }));
      const db = fakeDb(feedback, [caller], { organizationLabels: ten });

      await updateFeedbackTriage(
        setLabels([...ten.map((label) => label.id), "label_0"]),
        db,
      );

      expect(db.activityEntry.create).toHaveBeenCalledTimes(1);
    });

    it("writes the Labels beside a Priority, one entry each, in one transaction", async () => {
      const db = fakeDb(feedback, [caller], { organizationLabels });

      await updateFeedbackTriage(
        { ...setLabels(["label_bug"]), priority: "urgent" },
        db,
      );

      expect(db.$transaction).toHaveBeenCalledTimes(1);
      expect(
        db.activityEntry.create.mock.calls.map(
          (call) => (call[0] as { data: { type: string } }).data.type,
        ),
      ).toEqual(["feedback.priority_changed", "feedback.labels_changed"]);
    });
  });

  describe("No reply needed", () => {
    const dismiss = {
      ...byMember,
      assigneeId: undefined,
      awaitingReply: false as const,
    };

    it("ends Awaiting reply and records who said no reply was needed", async () => {
      const db = fakeDb(feedback, [caller]);

      await expect(updateFeedbackTriage(dismiss, db)).resolves.toEqual({
        id: "feedback_1",
      });

      expect(db.feedback.updateMany).toHaveBeenCalledWith({
        where: { id: "feedback_1", awaitingReplySince: { not: null } },
        data: { awaitingReplySince: null, replyAnsweredAt: expect.any(Date) },
      });
      expect(db.feedback.update).not.toHaveBeenCalled();
      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: {
          feedbackId: "feedback_1",
          type: "feedback.reply_not_needed",
          data: {},
          actorKind: "user",
          actorUserId: "user_1",
          actorReviewerId: null,
          actorTokenId: null,
          actorTracker: null,
          actorName: "Sam Lee",
          actorClientName: null,
        },
      });
    });

    it("succeeds and records nothing on a Feedback that is not Awaiting reply", async () => {
      const db = fakeDb(feedback, [caller], { isAwaitingReply: false });

      await expect(updateFeedbackTriage(dismiss, db)).resolves.toEqual({
        id: "feedback_1",
      });
      expect(db.activityEntry.create).not.toHaveBeenCalled();
      expect(db.announce).not.toHaveBeenCalled();
    });

    it("records an API token as the Actor, under the token's name", async () => {
      const db = fakeDb(feedback, []);

      await updateFeedbackTriage(
        { ...byToken, assigneeId: undefined, awaitingReply: false },
        db,
      );

      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: "feedback.reply_not_needed",
          actorKind: "api",
          actorTokenId: "token_1",
          actorUserId: null,
          actorName: "Release bot",
        }),
      });
    });

    it("refuses a User who is not a Member and ends nothing", async () => {
      const db = fakeDb(feedback, [null]);

      await expect(updateFeedbackTriage(dismiss, db)).rejects.toThrow(
        ForbiddenError,
      );
      expect(db.feedback.updateMany).not.toHaveBeenCalled();
    });

    it("ends nothing when a triage field beside it is refused", async () => {
      const db = fakeDb(feedback, [caller, null]);

      await expect(
        updateFeedbackTriage({ ...dismiss, assigneeId: "member_2" }, db),
      ).rejects.toThrow(AssigneeNotFoundError);
      expect(db.feedback.updateMany).not.toHaveBeenCalled();
      expect(db.announce).not.toHaveBeenCalled();
    });
  });

  describe("announcing feedback.updated", () => {
    const bug = { id: "label_bug", name: "Bug" };
    const checkout = { id: "label_checkout", name: "Checkout" };
    const copy = { id: "label_copy", name: "Copy" };

    it("announces an assignment with the Member ids before and after, and the Member who made it", async () => {
      const db = fakeDb(
        { ...feedback, assigneeId: "member_3", assignee: robin },
        [caller, alex],
      );

      await updateFeedbackTriage(byMember, db);

      expect(db.announce).toHaveBeenCalledTimes(1);
      expect(db.announce).toHaveBeenCalledWith({
        feedbackId: "feedback_1",
        changedBy: { kind: "user", userId: "user_1", name: "Sam Lee" },
        changes: { assignee: { from: "member_3", to: "member_2" } },
      });
    });

    it("records and announces the MCP client a Member acted through", async () => {
      const db = fakeDb(
        { ...feedback, assigneeId: "member_3", assignee: robin },
        [caller, alex],
      );

      await updateFeedbackTriage(
        {
          ...byMember,
          actor: { ...byMember.actor, clientName: "Claude Code" },
        },
        db,
      );

      expect(db.activityEntry.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          type: "feedback.assignee_changed",
          actorUserId: "user_1",
          actorName: "Sam Lee",
          actorClientName: "Claude Code",
        }),
      });
      expect(db.announce).toHaveBeenCalledWith(
        expect.objectContaining({
          changedBy: {
            kind: "user",
            userId: "user_1",
            clientName: "Claude Code",
            name: "Sam Lee",
          },
        }),
      );
    });

    it("announces an API token under its name", async () => {
      const db = fakeDb(feedback, [alex]);

      await updateFeedbackTriage(byToken, db);

      expect(db.announce).toHaveBeenCalledWith(
        expect.objectContaining({
          changedBy: {
            kind: "api",
            apiTokenId: "token_1",
            name: "Release bot",
          },
        }),
      );
    });

    it("announces one write of several fields once, with only what changed", async () => {
      const db = fakeDb(
        {
          ...feedback,
          priority: 2,
          dueDate: new Date("2026-12-20T00:00:00.000Z"),
          labels: [{ label: copy }, { label: bug }],
        },
        [caller],
        { organizationLabels: [bug, checkout, copy] },
      );

      await updateFeedbackTriage(
        {
          ...byMember,
          assigneeId: undefined,
          priority: "urgent",
          // Unchanged: absent from `changes`.
          dueDate: "2026-12-20",
          labelIds: ["label_checkout", "label_bug"],
          awaitingReply: false,
        },
        db,
      );

      expect(db.$transaction).toHaveBeenCalledTimes(1);
      expect(db.announce).toHaveBeenCalledTimes(1);
      expect(db.announce).toHaveBeenCalledWith({
        feedbackId: "feedback_1",
        changedBy: { kind: "user", userId: "user_1", name: "Sam Lee" },
        changes: {
          priority: { from: "medium", to: "urgent" },
          labels: {
            added: ["label_checkout"],
            removed: ["label_copy"],
            labelIds: ["label_bug", "label_checkout"],
          },
          awaitingReply: { from: true, to: false },
        },
      });
      expect(
        db.activityEntry.create.mock.calls.map(
          (call) => (call[0] as { data: { type: string } }).data.type,
        ),
      ).toEqual([
        "feedback.priority_changed",
        "feedback.labels_changed",
        "feedback.reply_not_needed",
      ]);
    });

    it("announces the due date as YYYY-MM-DD, and its removal as null", async () => {
      const db = fakeDb(
        { ...feedback, dueDate: new Date("2026-12-20T00:00:00.000Z") },
        [caller],
      );

      await updateFeedbackTriage(
        { ...byMember, assigneeId: undefined, dueDate: null },
        db,
      );

      expect(db.announce).toHaveBeenCalledWith(
        expect.objectContaining({
          changes: { dueDate: { from: "2026-12-20", to: null } },
        }),
      );
    });

    it("announces nothing for a value the Feedback already has", async () => {
      const db = fakeDb(
        { ...feedback, assigneeId: "member_2", assignee: alex },
        [caller],
      );

      await updateFeedbackTriage(byMember, db);

      expect(db.announce).not.toHaveBeenCalled();
    });

    it("keeps the write when the announcement fails", async () => {
      const db = fakeDb(feedback, [caller, alex], {
        announce: () => Promise.reject(new Error("Inngest is down")),
      });

      await expect(updateFeedbackTriage(byMember, db)).resolves.toEqual({
        id: "feedback_1",
      });
      expect(db.feedback.update).toHaveBeenCalledTimes(1);
    });
  });
});
