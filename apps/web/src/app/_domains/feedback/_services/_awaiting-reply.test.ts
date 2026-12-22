import { describe, expect, it } from "vitest";

import {
  answerAwaitingReply,
  dismissAwaitingReplyState,
  recheckAwaitingReplyAfterDeletion,
  startAwaitingReply,
} from "./_awaiting-reply";

type FakeDb = Parameters<typeof startAwaitingReply>[0];

type StoredFeedback = {
  id: string;
  awaitingReplySince: Date | null;
  replyAnsweredAt: Date | null;
};
type StoredComment = {
  feedbackId: string;
  authorKind: string;
  createdAt: Date;
};

const at = (time: string) => new Date(`2026-12-15T${time}:00Z`);

/**
 * A Feedback and its Comments in memory, answering the few queries the
 * Awaiting reply module makes, so each test asserts on the stored state.
 */
function fakeDb(
  feedback: Partial<StoredFeedback> = {},
  comments: StoredComment[] = [],
) {
  const stored: StoredFeedback = {
    id: "feedback_1",
    awaitingReplySince: null,
    replyAnsweredAt: null,
    ...feedback,
  };

  function matches(where: Record<string, unknown>) {
    if (where.id !== stored.id) return false;
    if (where.awaitingReplySince === null) {
      return stored.awaitingReplySince === null;
    }
    if (where.awaitingReplySince !== undefined) {
      return stored.awaitingReplySince !== null;
    }
    return true;
  }

  const db = {
    feedback: {
      updateMany: ({
        where,
        data,
      }: {
        where: Record<string, unknown>;
        data: Partial<StoredFeedback>;
      }) => {
        if (!matches(where)) return Promise.resolve({ count: 0 });
        Object.assign(stored, data);
        return Promise.resolve({ count: 1 });
      },
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === stored.id ? { ...stored } : null),
    },
    comment: {
      findFirst: ({
        where,
      }: {
        where: {
          feedbackId: string;
          authorKind: string;
          createdAt?: { gt: Date };
        };
      }) => {
        const found = comments
          .filter(
            (comment) =>
              comment.feedbackId === where.feedbackId &&
              comment.authorKind === where.authorKind &&
              (!where.createdAt || comment.createdAt > where.createdAt.gt),
          )
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];
        return Promise.resolve(found ? { createdAt: found.createdAt } : null);
      },
    },
  };

  return { db: db as unknown as FakeDb, stored };
}

const reviewerReply = (time: string): StoredComment => ({
  feedbackId: "feedback_1",
  authorKind: "reviewer",
  createdAt: at(time),
});

describe("startAwaitingReply", () => {
  it("makes a Feedback Awaiting reply since the Reviewer's Reply", async () => {
    const { db, stored } = fakeDb();

    await startAwaitingReply(db, {
      feedbackId: "feedback_1",
      replyAt: at("10:00"),
    });

    expect(stored.awaitingReplySince).toEqual(at("10:00"));
  });

  it("keeps the start of the oldest unanswered Reply", async () => {
    const { db, stored } = fakeDb({ awaitingReplySince: at("09:00") });

    await startAwaitingReply(db, {
      feedbackId: "feedback_1",
      replyAt: at("10:00"),
    });

    expect(stored.awaitingReplySince).toEqual(at("09:00"));
  });
});

describe("answerAwaitingReply", () => {
  it("ends the state and records when the team answered", async () => {
    const { db, stored } = fakeDb({ awaitingReplySince: at("09:00") });

    await answerAwaitingReply(db, {
      feedbackId: "feedback_1",
      at: at("11:00"),
    });

    expect(stored).toMatchObject({
      awaitingReplySince: null,
      replyAnsweredAt: at("11:00"),
    });
  });

  it("records the answer on a Feedback that was not Awaiting reply", async () => {
    const { db, stored } = fakeDb();

    await answerAwaitingReply(db, {
      feedbackId: "feedback_1",
      at: at("11:00"),
    });

    expect(stored.replyAnsweredAt).toEqual(at("11:00"));
  });
});

describe("dismissAwaitingReplyState", () => {
  it("ends the state of a Feedback Awaiting reply and says so", async () => {
    const { db, stored } = fakeDb({ awaitingReplySince: at("09:00") });

    await expect(
      dismissAwaitingReplyState(db, {
        feedbackId: "feedback_1",
        at: at("11:00"),
      }),
    ).resolves.toBe(true);
    expect(stored).toMatchObject({
      awaitingReplySince: null,
      replyAnsweredAt: at("11:00"),
    });
  });

  it("changes nothing on a Feedback that is not Awaiting reply", async () => {
    const { db, stored } = fakeDb({ replyAnsweredAt: at("08:00") });

    await expect(
      dismissAwaitingReplyState(db, {
        feedbackId: "feedback_1",
        at: at("11:00"),
      }),
    ).resolves.toBe(false);
    expect(stored).toMatchObject({
      awaitingReplySince: null,
      replyAnsweredAt: at("08:00"),
    });
  });
});

describe("recheckAwaitingReplyAfterDeletion", () => {
  it("ends the state when the only unanswered Reply was deleted", async () => {
    const { db, stored } = fakeDb(
      { awaitingReplySince: at("10:00"), replyAnsweredAt: at("09:00") },
      [reviewerReply("08:00")],
    );

    await recheckAwaitingReplyAfterDeletion(db, { feedbackId: "feedback_1" });

    expect(stored.awaitingReplySince).toBeNull();
  });

  it("moves the start to the oldest unanswered Reply left", async () => {
    const { db, stored } = fakeDb(
      { awaitingReplySince: at("10:00"), replyAnsweredAt: at("09:00") },
      [reviewerReply("08:00"), reviewerReply("12:00"), reviewerReply("11:00")],
    );

    await recheckAwaitingReplyAfterDeletion(db, { feedbackId: "feedback_1" });

    expect(stored.awaitingReplySince).toEqual(at("11:00"));
  });

  it("counts every Reply left when the team never answered", async () => {
    const { db, stored } = fakeDb({ awaitingReplySince: at("10:00") }, [
      reviewerReply("11:00"),
    ]);

    await recheckAwaitingReplyAfterDeletion(db, { feedbackId: "feedback_1" });

    expect(stored.awaitingReplySince).toEqual(at("11:00"));
  });

  it("does not restart the state when an answered Reply was deleted", async () => {
    const { db, stored } = fakeDb({ replyAnsweredAt: at("09:00") }, [
      reviewerReply("08:00"),
    ]);

    await recheckAwaitingReplyAfterDeletion(db, { feedbackId: "feedback_1" });

    expect(stored.awaitingReplySince).toBeNull();
  });
});
