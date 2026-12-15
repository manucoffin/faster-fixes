import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/inngest", () => ({ inngest: { send: vi.fn() } }));

const { prismaStatusConvergence } =
  await import("./_prisma-status-convergence");

type FakeDb = NonNullable<Parameters<typeof prismaStatusConvergence>[0]>;

type StoredFeedback = {
  id: string;
  status: string;
  awaitingReplySince: Date | null;
  replyAnsweredAt: Date | null;
};

const REPLY_AT = new Date("2026-12-14T09:00:00Z");

/**
 * Feedback rows in memory behind the guarded Status write, so each test reads
 * the stored Awaiting reply columns afterwards.
 */
function fakeDb(rows: StoredFeedback[]) {
  const stored = new Map(rows.map((row) => [row.id, { ...row }]));
  const tx = {
    feedback: {
      findMany: ({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(
          where.id.in.flatMap((id) => {
            const row = stored.get(id);
            return row ? [{ id: row.id, status: row.status }] : [];
          }),
        ),
      updateManyAndReturn: ({
        where,
        data,
      }: {
        where: { id: { in: string[] }; status: { in: string[] } };
        data: Partial<StoredFeedback>;
      }) =>
        Promise.resolve(
          where.id.in.flatMap((id) => {
            const row = stored.get(id);
            if (!row || !where.status.in.includes(row.status)) return [];
            Object.assign(row, data);
            return [{ id }];
          }),
        ),
    },
    user: {
      findUnique: () => Promise.resolve({ name: "Alex Martin" }),
    },
    activityEntry: { createMany: vi.fn() },
  };
  const db = {
    $transaction: (fn: (client: unknown) => Promise<unknown>) => fn(tx),
  };
  return { db: db as unknown as FakeDb, stored };
}

function awaitingFeedback(status: string): StoredFeedback {
  return {
    id: "feedback_1",
    status,
    awaitingReplySince: REPLY_AT,
    replyAnsweredAt: null,
  };
}

const user = { kind: "user" as const, userId: "user_1" };
const tracker = { kind: "tracker" as const, tracker: "linear" as const };

describe("prismaStatusConvergence store", () => {
  it.each([
    ["resolved", user],
    ["archived", user],
    ["resolved", tracker],
  ] as const)(
    "ends Awaiting reply when the Status becomes %s",
    async (status, actor) => {
      const { db, stored } = fakeDb([awaitingFeedback("in_progress")]);

      await prismaStatusConvergence(db).store.writeStatuses({
        feedbackIds: ["feedback_1"],
        status,
        actor,
      });

      expect(stored.get("feedback_1")).toMatchObject({
        status,
        awaitingReplySince: null,
        replyAnsweredAt: expect.any(Date),
      });
    },
  );

  it.each([
    ["resolved", "new"],
    ["archived", "new"],
    ["new", "in_progress"],
  ] as const)(
    "leaves Awaiting reply alone from %s to %s",
    async (previous, status) => {
      const { db, stored } = fakeDb([awaitingFeedback(previous)]);

      await prismaStatusConvergence(db).store.writeStatuses({
        feedbackIds: ["feedback_1"],
        status,
        actor: user,
      });

      expect(stored.get("feedback_1")).toMatchObject({
        status,
        awaitingReplySince: REPLY_AT,
        replyAnsweredAt: null,
      });
    },
  );

  it("leaves Awaiting reply alone when a resolved Feedback is resolved again", async () => {
    const { db, stored } = fakeDb([awaitingFeedback("resolved")]);

    await prismaStatusConvergence(db).store.writeStatuses({
      feedbackIds: ["feedback_1"],
      status: "resolved",
      actor: tracker,
    });

    expect(stored.get("feedback_1")).toMatchObject({
      awaitingReplySince: REPLY_AT,
      replyAnsweredAt: null,
    });
  });

  it("ends Awaiting reply on each Feedback of a bulk change", async () => {
    const { db, stored } = fakeDb([
      { ...awaitingFeedback("new"), id: "feedback_1" },
      { ...awaitingFeedback("in_progress"), id: "feedback_2" },
    ]);

    await prismaStatusConvergence(db).store.writeStatuses({
      feedbackIds: ["feedback_1", "feedback_2"],
      status: "archived",
      actor: user,
    });

    expect(stored.get("feedback_1")?.awaitingReplySince).toBeNull();
    expect(stored.get("feedback_2")?.awaitingReplySince).toBeNull();
  });
});
