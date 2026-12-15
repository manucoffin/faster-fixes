import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

import { dismissAwaitingReply } from "./dismiss-awaiting-reply";

type FakeDb = NonNullable<Parameters<typeof dismissAwaitingReply>[1]>;

function fakeDb({
  feedback = { project: { organizationId: "org_1" } } as {
    project: { organizationId: string };
  } | null,
  membership = { user: { name: "Sam Lee", email: "sam@example.com" } } as {
    user: { name: string; email: string };
  } | null,
  isAwaitingReply = true,
  coveredFeedback = {
    id: "feedback_1",
    project: { organizationId: "org_1" },
  } as { id: string; project: { organizationId: string } } | null,
} = {}) {
  const db = {
    agentToken: {
      findUnique: vi.fn().mockResolvedValue({ name: "Release bot" }),
    },
    feedback: {
      findUnique: vi.fn().mockResolvedValue(feedback),
      findFirst: vi.fn().mockResolvedValue(coveredFeedback),
      updateMany: vi.fn().mockResolvedValue({ count: isAwaitingReply ? 1 : 0 }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    activityEntry: { create: vi.fn() },
    $transaction: (fn: (tx: unknown) => Promise<unknown>) => fn(db),
  };
  return db as unknown as FakeDb & {
    feedback: {
      updateMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    activityEntry: { create: ReturnType<typeof vi.fn> };
  };
}

const input = {
  feedbackId: "feedback_1",
  actor: { kind: "user" as const, userId: "user_1" },
};

describe("dismissAwaitingReply", () => {
  it("ends Awaiting reply and records who said no reply was needed", async () => {
    const db = fakeDb();

    await expect(dismissAwaitingReply(input, db)).resolves.toEqual({
      id: "feedback_1",
    });

    expect(db.feedback.updateMany).toHaveBeenCalledWith({
      where: { id: "feedback_1", awaitingReplySince: { not: null } },
      data: { awaitingReplySince: null, replyAnsweredAt: expect.any(Date) },
    });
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
      },
    });
  });

  it("succeeds and records nothing on a Feedback that is not Awaiting reply", async () => {
    const db = fakeDb({ isAwaitingReply: false });

    await expect(dismissAwaitingReply(input, db)).resolves.toEqual({
      id: "feedback_1",
    });
    expect(db.activityEntry.create).not.toHaveBeenCalled();
  });

  it("names a Member without a name by their email", async () => {
    const db = fakeDb({
      membership: { user: { name: "", email: "sam@example.com" } },
    });

    await dismissAwaitingReply(input, db);

    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorName: "sam@example.com",
      }) as unknown,
    });
  });

  it("refuses a User who is not a Member of the Feedback's Organization", async () => {
    const db = fakeDb({ membership: null });

    await expect(dismissAwaitingReply(input, db)).rejects.toThrow(
      ForbiddenError,
    );
    expect(db.feedback.updateMany).not.toHaveBeenCalled();
  });

  it("reports an unknown Feedback as not found", async () => {
    await expect(
      dismissAwaitingReply(input, fakeDb({ feedback: null })),
    ).rejects.toThrow(new NotFoundError("Feedback not found."));
  });

  it("records an API token as the Actor, under the token's name", async () => {
    const db = fakeDb();

    await dismissAwaitingReply(
      {
        feedbackId: "feedback_1",
        actor: { kind: "api", apiTokenId: "token_1" },
        projectIds: ["project_1"],
      },
      db,
    );

    expect(db.feedback.findFirst).toHaveBeenCalledWith({
      where: { id: "feedback_1", projectId: { in: ["project_1"] } },
      select: {
        reviewerId: true,
        project: { select: { organizationId: true } },
      },
    });
    expect(db.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "feedback.reply_not_needed",
        actorKind: "api",
        actorTokenId: "token_1",
        actorUserId: null,
        actorName: "Release bot",
      }) as unknown,
    });
  });

  it("reports a Feedback outside the token's Projects as not found", async () => {
    const db = fakeDb({ coveredFeedback: null });

    await expect(
      dismissAwaitingReply(
        {
          feedbackId: "feedback_1",
          actor: { kind: "api", apiTokenId: "token_1" },
          projectIds: ["project_2"],
        },
        db,
      ),
    ).rejects.toThrow(NotFoundError);
    expect(db.feedback.updateMany).not.toHaveBeenCalled();
  });
});
