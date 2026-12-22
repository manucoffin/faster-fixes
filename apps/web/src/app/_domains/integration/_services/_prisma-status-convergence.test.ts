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
  reviewerId?: string;
  resolutionNoticePending?: boolean;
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
            return [{ id, reviewerId: row.reviewerId ?? "reviewer_1" }];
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

  it.each([user, tracker])(
    "marks a resolution notice pending when the Feedback becomes resolved, and returns its Reviewer",
    async (actor) => {
      const { db, stored } = fakeDb([
        { ...awaitingFeedback("in_progress"), reviewerId: "reviewer_7" },
      ]);

      const written = await prismaStatusConvergence(db).store.writeStatuses({
        feedbackIds: ["feedback_1"],
        status: "resolved",
        actor,
      });

      expect(written).toEqual([
        {
          id: "feedback_1",
          previousStatus: "in_progress",
          reviewerId: "reviewer_7",
          actorName: actor.kind === "user" ? "Alex Martin" : "Linear",
        },
      ]);
      expect(stored.get("feedback_1")?.resolutionNoticePending).toBe(true);
    },
  );

  it.each(["new", "in_progress", "archived"] as const)(
    "clears the resolution notice when a resolved Feedback becomes %s",
    async (status) => {
      const { db, stored } = fakeDb([
        { ...awaitingFeedback("resolved"), resolutionNoticePending: true },
      ]);

      await prismaStatusConvergence(db).store.writeStatuses({
        feedbackIds: ["feedback_1"],
        status,
        actor: user,
      });

      expect(stored.get("feedback_1")?.resolutionNoticePending).toBe(false);
    },
  );

  it("leaves the resolution notice alone when a resolved Feedback is resolved again", async () => {
    const { db, stored } = fakeDb([
      { ...awaitingFeedback("resolved"), resolutionNoticePending: false },
    ]);

    await prismaStatusConvergence(db).store.writeStatuses({
      feedbackIds: ["feedback_1"],
      status: "resolved",
      actor: user,
    });

    expect(stored.get("feedback_1")?.resolutionNoticePending).toBe(false);
  });
});

/** One stored Issue link per Tracker table, deleted through the store's detach. */
function fakeLinkDb() {
  const rows = {
    links: new Map<string, Record<string, unknown>>([
      [
        "github_link",
        {
          feedbackId: "feedback_1",
          issueNumber: 12,
          issueUrl: "https://github.com/acme/site/issues/12",
        },
      ],
      [
        "linear_link",
        {
          feedbackId: "feedback_1",
          issueIdentifier: "ENG-4",
          issueUrl: "https://linear.app/acme/issue/ENG-4",
        },
      ],
      [
        "jira_link",
        {
          feedbackId: "feedback_1",
          issueKey: "PAY-7",
          issueUrl: "https://acme.atlassian.net/browse/PAY-7",
        },
      ],
      [
        "trello_link",
        {
          feedbackId: "feedback_1",
          cardShortLink: "aBc123",
          cardUrl: "https://trello.com/c/aBc123",
        },
      ],
    ]),
    activityEntries: [] as Record<string, unknown>[],
  };
  const table = {
    delete: async ({ where }: { where: { id: string } }) => {
      const row = rows.links.get(where.id);
      rows.links.delete(where.id);
      return row;
    },
  };
  const tx = {
    feedbackIssueLink: table,
    feedbackLinearIssueLink: table,
    feedbackJiraIssueLink: table,
    feedbackTrelloIssueLink: table,
    activityEntry: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        rows.activityEntries.push(data);
      },
    },
  };
  const db = {
    $transaction: (fn: (client: unknown) => Promise<unknown>) => fn(tx),
  };
  return { db: db as unknown as FakeDb, rows };
}

describe("prismaStatusConvergence store detachIssueLink", () => {
  it.each([
    ["github", "GitHub", "#12", "https://github.com/acme/site/issues/12"],
    ["linear", "Linear", "ENG-4", "https://linear.app/acme/issue/ENG-4"],
    ["jira", "Jira", "PAY-7", "https://acme.atlassian.net/browse/PAY-7"],
    ["trello", "Trello", "aBc123", "https://trello.com/c/aBc123"],
  ] as const)(
    "removes the %s Issue link and records it with the Tracker as Actor",
    async (tracker, trackerName, key, url) => {
      const { db, rows } = fakeLinkDb();

      await prismaStatusConvergence(db).store.detachIssueLink({
        tracker,
        id: `${tracker}_link`,
      });

      expect(rows.links.has(`${tracker}_link`)).toBe(false);
      expect(rows.activityEntries).toEqual([
        expect.objectContaining({
          feedbackId: "feedback_1",
          type: "feedback.issue_link_removed",
          data: { tracker, issue: { key, url } },
          actorKind: "tracker",
          actorTracker: tracker,
          actorName: trackerName,
        }),
      ]);
    },
  );
});
