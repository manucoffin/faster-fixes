import { describe, expect, it, vi } from "vitest";

import { toIssueLinkActor } from "../_helpers/to-issue-link-actor";
import { createIssueLink, type IssueLinkCreate } from "./create-issue-link";

type FakeDb = NonNullable<Parameters<typeof createIssueLink>[1]>;

/** Issue links and Activity entries in memory, written only by a committed transaction. */
function fakeDb() {
  const rows = {
    issueLinks: [] as { tracker: string; data: unknown }[],
    activityEntries: [] as Record<string, unknown>[],
  };
  const linkTable = (tracker: string) => ({
    create: vi.fn(async ({ data }: { data: unknown }) => {
      rows.issueLinks.push({ tracker, data });
    }),
  });
  const tx = {
    feedbackIssueLink: linkTable("github"),
    feedbackLinearIssueLink: linkTable("linear"),
    feedbackJiraIssueLink: linkTable("jira"),
    feedbackTrelloIssueLink: linkTable("trello"),
    activityEntry: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        rows.activityEntries.push(data);
      }),
    },
  };
  const db = {
    user: {
      findUnique: vi.fn(async () => ({
        name: "Alex Martin",
        email: "alex@example.test",
      })),
    },
    $transaction: (run: (client: typeof tx) => Promise<unknown>) => run(tx),
  };
  return { db: db as unknown as FakeDb, rows };
}

const links: [IssueLinkCreate, { key: string; url: string }][] = [
  [
    {
      tracker: "github",
      data: {
        feedbackId: "feedback_1",
        projectGitHubLinkId: "link_1",
        issueNumber: 12,
        issueUrl: "https://github.com/acme/site/issues/12",
      },
    },
    { key: "#12", url: "https://github.com/acme/site/issues/12" },
  ],
  [
    {
      tracker: "linear",
      data: {
        feedbackId: "feedback_1",
        projectLinearLinkId: "link_1",
        issueId: "issue_1",
        issueIdentifier: "ENG-4",
        issueUrl: "https://linear.app/acme/issue/ENG-4",
        issueStateId: "state_1",
        issueStateType: "unstarted",
      },
    },
    { key: "ENG-4", url: "https://linear.app/acme/issue/ENG-4" },
  ],
  [
    {
      tracker: "jira",
      data: {
        feedbackId: "feedback_1",
        projectJiraLinkId: "link_1",
        issueId: "10001",
        issueKey: "PAY-7",
        issueUrl: "https://acme.atlassian.net/browse/PAY-7",
        issueStatusCategory: "new",
      },
    },
    { key: "PAY-7", url: "https://acme.atlassian.net/browse/PAY-7" },
  ],
  [
    {
      tracker: "trello",
      data: {
        feedbackId: "feedback_1",
        projectTrelloLinkId: "link_1",
        cardId: "card_1",
        cardShortLink: "aBc123",
        cardUrl: "https://trello.com/c/aBc123",
        listId: "list_1",
      },
    },
    { key: "aBc123", url: "https://trello.com/c/aBc123" },
  ],
];

describe("createIssueLink", () => {
  it.each(links)(
    "stores a $tracker Issue link with its entry, citing the Issue",
    async (link, issue) => {
      const { db, rows } = fakeDb();

      await createIssueLink({ link, actor: { kind: "system" } }, db);

      expect(rows.issueLinks).toEqual([
        { tracker: link.tracker, data: link.data },
      ]);
      expect(rows.activityEntries).toEqual([
        expect.objectContaining({
          feedbackId: "feedback_1",
          type: "feedback.issue_link_created",
          data: { tracker: link.tracker, issue },
        }),
      ]);
    },
  );

  it("records Faster Fixes as the Actor of an Issue created on its own", async () => {
    const { db, rows } = fakeDb();

    await createIssueLink(
      { link: links[0]![0], actor: toIssueLinkActor(undefined) },
      db,
    );

    expect(rows.activityEntries[0]).toMatchObject({
      actorKind: "system",
      actorUserId: null,
      actorName: "Faster Fixes",
    });
  });

  it("records the Member who asked for the Issue", async () => {
    const { db, rows } = fakeDb();

    await createIssueLink(
      { link: links[1]![0], actor: toIssueLinkActor("user_1") },
      db,
    );

    expect(rows.activityEntries[0]).toMatchObject({
      actorKind: "user",
      actorUserId: "user_1",
      actorName: "Alex Martin",
    });
  });
});
