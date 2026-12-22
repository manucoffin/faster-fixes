import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  activityEntryRow,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeActivityTable,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

type Entry = Record<string, unknown> & { id: string };
type ListBody = { data: Entry[]; next_cursor: string | null };

async function list(query = "") {
  const response = await apiV2App.fetch(apiV2Request(`/activity${query}`));
  return { status: response.status, body: (await response.json()) as ListBody };
}

const ids = (body: ListBody) => body.data.map(({ id }) => id);

/** The one entry the list answers, after seeding `entries`. */
async function only(
  entry: ReturnType<typeof activityEntryRow>,
  cited: Omit<Parameters<typeof fakeActivityTable>[0], "entries"> = {},
) {
  fakeActivityTable({ entries: [entry], ...cited });
  const { status, body } = await list();
  expect(status).toBe(200);
  expect(body.data).toHaveLength(1);
  return body.data[0]!;
}

const ALEX = { id: "user_1", name: "Alex Martin", memberId: "member_1" };

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["feedbacks:read"]);
});

describe("GET /api/v2/activity", () => {
  it("answers an entry with its Feedback, Project, Actor and instant, and no updated_at", async () => {
    const entry = await only(activityEntryRow("entry_1"), { users: [ALEX] });

    expect(entry).toEqual({
      id: "entry_1",
      type: "feedback.description_edited",
      feedback_id: "feedback_1",
      project: { id: PROJECT_ID, name: `Project ${PROJECT_ID}` },
      actor: {
        type: "user",
        user: { id: "user_1", name: "Alex Martin" },
        client: null,
      },
      changes: {},
      created_at: "2026-11-04T10:00:00.000Z",
    });
  });

  describe("changes of each entry type", () => {
    const issue = {
      tracker: "linear",
      issue: { key: "ENG-4", url: "https://linear.app/acme/issue/ENG-4" },
    };
    const cases: [string, Record<string, unknown>, Record<string, unknown>][] =
      [
        ["feedback.created", { origin: "video" }, { origin: "video" }],
        [
          "feedback.status_changed",
          { previousStatus: "new", newStatus: "resolved" },
          { from: "new", to: "resolved" },
        ],
        [
          "feedback.priority_changed",
          { previousPriority: null, newPriority: "urgent" },
          { from: null, to: "urgent" },
        ],
        [
          "feedback.due_date_changed",
          { previousDueDate: "2026-11-20", newDueDate: null },
          { from: "2026-11-20", to: null },
        ],
        [
          "feedback.labels_changed",
          {
            added: [{ id: "label_1", name: "Checkout" }],
            removed: [{ id: "label_2", name: "Mobile" }],
          },
          {
            added: [{ id: "label_1", name: "Checkout" }],
            removed: [{ id: "label_2", name: "Mobile" }],
          },
        ],
        ["feedback.description_edited", {}, {}],
        ["feedback.issue_link_created", issue, issue],
        ["feedback.issue_link_removed", issue, issue],
        ["feedback.recording_removed", {}, {}],
        [
          "feedback.attachment_removed",
          { filename: "invoice.pdf", parent: "comment" },
          { filename: "invoice.pdf", parent: "comment" },
        ],
        ["feedback.reply_not_needed", {}, {}],
      ];

    it.each(cases)("%s", async (type, data, changes) => {
      const entry = await only(activityEntryRow("entry_1", { type, data }));
      expect(entry).toMatchObject({ type });
      expect(entry.changes).toEqual(changes);
    });

    it("feedback.assignee_changed gives each assignee's Member id and current name", async () => {
      const entry = await only(
        activityEntryRow("entry_1", {
          type: "feedback.assignee_changed",
          data: {
            previousAssignee: null,
            newAssignee: { id: "user_1", name: "Alex (kept)" },
          },
        }),
        { users: [ALEX] },
      );
      expect(entry.changes).toEqual({
        from: null,
        to: { id: "member_1", name: "Alex Martin" },
      });
    });

    it("feedback.comment_deleted gives the kind and the author, never the text", async () => {
      const entry = await only(
        activityEntryRow("entry_1", {
          type: "feedback.comment_deleted",
          data: {
            visibility: "reviewer",
            author: { kind: "reviewer", id: "reviewer_1", name: "Dana" },
            body: "The text of the Comment",
          },
        }),
        { reviewers: [{ id: "reviewer_1", name: "Dana Lee" }] },
      );
      expect(entry.changes).toEqual({
        visibility: "reviewer",
        author: {
          type: "reviewer",
          reviewer: { id: "reviewer_1", name: "Dana Lee" },
        },
      });
      expect(JSON.stringify(entry)).not.toContain("The text of the Comment");
    });
  });

  describe("the five Actors", () => {
    it.each([
      [
        { kind: "user", userId: "user_1", name: "Alex (kept)" } as const,
        {
          type: "user",
          user: { id: "user_1", name: "Alex Martin" },
          client: null,
        },
      ],
      [
        {
          kind: "user",
          userId: "user_1",
          name: "Alex (kept)",
          clientName: "Claude Code",
        } as const,
        {
          type: "user",
          user: { id: "user_1", name: "Alex Martin" },
          client: { name: "Claude Code" },
        },
      ],
      [
        { kind: "reviewer", reviewerId: "reviewer_1", name: "Dana" } as const,
        { type: "reviewer", reviewer: { id: "reviewer_1", name: "Dana Lee" } },
      ],
      [
        { kind: "api", tokenId: "token_9", name: "Release bot" } as const,
        { type: "api", token: { id: "token_9", name: "Deploy bot" } },
      ],
      [
        { kind: "tracker", tracker: "jira", name: "Jira" } as const,
        { type: "tracker", tracker: "jira" },
      ],
      [{ kind: "system", name: "Faster Fixes" } as const, { type: "system" }],
    ])("%o", async (actor, expected) => {
      const entry = await only(activityEntryRow("entry_1", { actor }), {
        users: [ALEX],
        reviewers: [{ id: "reviewer_1", name: "Dana Lee" }],
        tokens: [{ id: "token_9", name: "Deploy bot" }],
      });
      expect(entry.actor).toEqual(expected);
    });
  });

  describe("names and ids once a record changes or is gone", () => {
    it("gives a renamed Member their current name", async () => {
      const entry = await only(activityEntryRow("entry_1"), {
        users: [{ ...ALEX, name: "Alex Moreau" }],
      });
      expect(entry.actor).toEqual({
        type: "user",
        user: { id: "user_1", name: "Alex Moreau" },
        client: null,
      });
    });

    it("keeps the copy and the User id of a Member who left", async () => {
      const entry = await only(activityEntryRow("entry_1"), {
        users: [{ ...ALEX, name: "Alex Moreau", memberId: null }],
      });
      expect(entry.actor).toEqual({
        type: "user",
        user: { id: "user_1", name: "Alex Martin (kept)" },
        client: null,
      });
    });

    it("names a deleted User 'Deleted user', with no id", async () => {
      const entry = await only(
        activityEntryRow("entry_1", {
          actor: { kind: "user", userId: null, name: "Deleted user" },
        }),
      );
      expect(entry.actor).toEqual({
        type: "user",
        user: { id: null, name: "Deleted user" },
        client: null,
      });
    });

    it("keeps the name of a deleted token, with no id", async () => {
      const entry = await only(
        activityEntryRow("entry_1", {
          actor: { kind: "api", tokenId: null, name: "Release bot" },
        }),
      );
      expect(entry.actor).toEqual({
        type: "api",
        token: { id: null, name: "Release bot" },
      });
    });

    it("gives an assignee who left no Member id and their kept name, and a deleted one 'Deleted user'", async () => {
      const entry = await only(
        activityEntryRow("entry_1", {
          type: "feedback.assignee_changed",
          data: {
            previousAssignee: { id: "user_1", name: "Alex (kept)" },
            newAssignee: { id: null, name: "Deleted user" },
          },
        }),
        { users: [{ ...ALEX, memberId: null }] },
      );
      expect(entry.changes).toEqual({
        from: { id: null, name: "Alex (kept)" },
        to: { id: null, name: "Deleted user" },
      });
    });

    it("gives a deleted Comment's author their current name, or the copy with no id once gone", async () => {
      fakeActivityTable({
        entries: [
          activityEntryRow("renamed", {
            type: "feedback.comment_deleted",
            createdAt: "2026-11-04T10:02:00.000Z",
            data: {
              visibility: "internal",
              author: { kind: "user", id: "user_1", name: "Alex (kept)" },
            },
          }),
          activityEntryRow("deleted", {
            type: "feedback.comment_deleted",
            createdAt: "2026-11-04T10:01:00.000Z",
            data: {
              visibility: "internal",
              author: { kind: "api", id: "token_gone", name: "Old bot" },
            },
          }),
        ],
        users: [{ ...ALEX, name: "Alex Moreau" }],
      });

      const { body } = await list();
      expect(body.data.map(({ changes }) => changes)).toEqual([
        {
          visibility: "internal",
          author: {
            type: "user",
            user: { id: "user_1", name: "Alex Moreau" },
            client: null,
          },
        },
        {
          visibility: "internal",
          author: { type: "api", token: { id: null, name: "Old bot" } },
        },
      ]);
    });

    it("keeps a Label's stored name and id, even once renamed or deleted", async () => {
      const entry = await only(
        activityEntryRow("entry_1", {
          type: "feedback.labels_changed",
          data: { added: [], removed: [{ id: "label_gone", name: "Old" }] },
        }),
      );
      expect(entry.changes).toEqual({
        added: [],
        removed: [{ id: "label_gone", name: "Old" }],
      });
    });
  });

  it("reads the cited records in a fixed number of queries", async () => {
    fakeActivityTable({
      entries: Array.from({ length: 20 }, (_, index) =>
        activityEntryRow(`entry_${index}`, {
          actor: { kind: "user", userId: `user_${index}`, name: "Kept" },
        }),
      ),
    });

    await list();
    expect(apiV2Prisma.user.findMany).toHaveBeenCalledTimes(1);
  });

  it("gives a token restricted to some Projects their entries only", async () => {
    seedApiToken({
      ...apiTokenRow(undefined, { chosenProjectIds: [OTHER_PROJECT_ID] }),
      scopes: ["feedbacks:read"],
    });
    fakeActivityTable({
      entries: [
        activityEntryRow("covered", { projectId: OTHER_PROJECT_ID }),
        activityEntryRow("elsewhere", { projectId: PROJECT_ID }),
      ],
    });

    const { body } = await list();
    expect(ids(body)).toEqual(["covered"]);
  });

  describe("order and paging", () => {
    beforeEach(() => {
      fakeActivityTable({
        entries: [
          activityEntryRow("b", { createdAt: "2026-11-04T10:02:00.000Z" }),
          activityEntryRow("a", { createdAt: "2026-11-04T10:01:00.000Z" }),
          activityEntryRow("c2", { createdAt: "2026-11-04T10:03:00.000Z" }),
          activityEntryRow("c1", { createdAt: "2026-11-04T10:03:00.000Z" }),
        ],
      });
    });

    it("answers newest first by default, entries sharing an instant by id", async () => {
      expect(ids((await list()).body)).toEqual(["c2", "c1", "b", "a"]);
    });

    it("answers oldest first with sort=created_at", async () => {
      expect(ids((await list("?sort=created_at")).body)).toEqual([
        "a",
        "b",
        "c1",
        "c2",
      ]);
    });

    it("neither skips nor repeats entries sharing an instant across two pages", async () => {
      const first = await list("?limit=1");
      expect(ids(first.body)).toEqual(["c2"]);

      const second = await list(`?limit=3&cursor=${first.body.next_cursor}`);
      expect(ids(second.body)).toEqual(["c1", "b", "a"]);
      expect(second.body.next_cursor).toBeNull();
    });

    it("answers 400 invalid_cursor to a cursor sent with another sort", async () => {
      const first = await list("?limit=1");
      const reused = await list(
        `?sort=created_at&cursor=${first.body.next_cursor}`,
      );

      expect(reused).toMatchObject({
        status: 400,
        body: { code: "invalid_cursor" },
      });
    });
  });

  describe("filters", () => {
    // Newest first: e5 .. e1.
    beforeEach(() => {
      fakeActivityTable({
        entries: [
          activityEntryRow("e5", {
            feedbackId: "feedback_3",
            projectId: OTHER_PROJECT_ID,
            type: "feedback.status_changed",
            data: { previousStatus: "new", newStatus: "resolved" },
            createdAt: "2026-11-05T10:00:00.000Z",
            actor: { kind: "tracker", tracker: "jira", name: "Jira" },
          }),
          activityEntryRow("e4", {
            feedbackId: "feedback_2",
            type: "feedback.status_changed",
            data: { previousStatus: "new", newStatus: "in_progress" },
            createdAt: "2026-11-04T12:00:00.000Z",
            actor: { kind: "api", tokenId: "token_9", name: "Deploy bot" },
          }),
          activityEntryRow("e3", {
            feedbackId: "feedback_1",
            createdAt: "2026-11-04T11:00:00.000Z",
            actor: { kind: "reviewer", reviewerId: "reviewer_1", name: "Dana" },
          }),
          activityEntryRow("e2", {
            feedbackId: "feedback_1",
            type: "feedback.status_changed",
            data: { previousStatus: "new", newStatus: "in_progress" },
            createdAt: "2026-11-04T10:00:00.000Z",
            actor: { kind: "system", name: "Faster Fixes" },
          }),
          activityEntryRow("e1", {
            feedbackId: "feedback_1",
            createdAt: "2026-11-03T10:00:00.000Z",
          }),
        ],
        feedbacks: { feedback_quiet: PROJECT_ID },
      });
    });

    it.each([
      ["feedback=feedback_1", ["e3", "e2", "e1"]],
      ["feedback=feedback_2,feedback_3", ["e5", "e4"]],
      [`project=${OTHER_PROJECT_ID}`, ["e5"]],
      [
        `project=${PROJECT_ID},${OTHER_PROJECT_ID}`,
        ["e5", "e4", "e3", "e2", "e1"],
      ],
      ["type=feedback.status_changed", ["e5", "e4", "e2"]],
      [
        "type=feedback.description_edited,feedback.status_changed",
        ["e5", "e4", "e3", "e2", "e1"],
      ],
      ["actor=user", ["e1"]],
      ["actor=api,tracker", ["e5", "e4"]],
      ["actor=user_1", ["e1"]],
      ["actor=token_9,reviewer_1", ["e4", "e3"]],
      ["actor=system,token_9", ["e4", "e2"]],
      ["actor=nobody", []],
      ["created_after=2026-11-04T10:00:00Z", ["e5", "e4", "e3"]],
      ["created_before=2026-11-04T12:00:00Z", ["e3", "e2", "e1"]],
      [
        "created_after=2026-11-04T10:00:00Z&created_before=2026-11-05T10:00:00Z",
        ["e4", "e3"],
      ],
      ["feedback=feedback_1&type=feedback.status_changed", ["e2"]],
      ["type=feedback.status_changed&actor=api", ["e4"]],
    ])("%s", async (query, expected) => {
      const { status, body } = await list(`?${query}`);
      expect(status).toBe(200);
      expect(ids(body)).toEqual(expected);
    });

    it("gives an empty list for a covered Feedback that a covered project excludes", async () => {
      expect(
        ids(
          (await list(`?feedback=feedback_1&project=${OTHER_PROJECT_ID}`)).body,
        ),
      ).toEqual([]);
    });

    it("gives an empty list for a covered Feedback with no entry", async () => {
      expect(await list("?feedback=feedback_quiet")).toEqual({
        status: 200,
        body: { data: [], next_cursor: null },
      });
    });

    it.each([
      "feedback=feedback_unknown",
      "feedback=feedback_1,feedback_unknown",
      "project=project_unknown",
      `project=${PROJECT_ID},project_unknown`,
    ])(
      "answers 404 not_found to %s, with nothing of the covered one",
      async (query) => {
        const { status, body } = await list(`?${query}`);
        expect(status).toBe(404);
        expect(body).toMatchObject({ code: "not_found" });
        expect(body).not.toHaveProperty("data");
        expect(apiV2Prisma.activityEntry.findMany).not.toHaveBeenCalled();
      },
    );

    it("answers 404 to a Feedback or a Project the restricted token does not cover", async () => {
      seedApiToken({
        ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
        scopes: ["feedbacks:read"],
      });

      expect((await list("?feedback=feedback_3")).status).toBe(404);
      expect((await list(`?project=${OTHER_PROJECT_ID}`)).status).toBe(404);
      expect(ids((await list("?feedback=feedback_2")).body)).toEqual(["e4"]);
    });

    it.each([
      "type=feedback.teleported",
      "type=feedback.status_changed,feedback.teleported",
      "created_after=2026-11-04",
      "created_before=yesterday",
      "created_after=2026-11-04T10:00:00%2B02:00",
      "feedback=",
    ])("answers 400 to %s", async (query) => {
      expect((await list(`?${query}`)).status).toBe(400);
    });

    it("pages through a filtered list with its cursor", async () => {
      const first = await list("?type=feedback.status_changed&limit=2");
      expect(ids(first.body)).toEqual(["e5", "e4"]);

      const second = await list(
        `?type=feedback.status_changed&limit=2&cursor=${first.body.next_cursor}`,
      );
      expect(ids(second.body)).toEqual(["e2"]);
      expect(second.body.next_cursor).toBeNull();
    });

    it("answers 400 invalid_cursor to a cursor sent with another filter", async () => {
      const first = await list("?type=feedback.status_changed&limit=1");

      for (const query of [
        "",
        "type=feedback.description_edited&",
        "type=feedback.status_changed&actor=api&",
      ]) {
        expect(
          await list(`?${query}cursor=${first.body.next_cursor}`),
        ).toMatchObject({ status: 400, body: { code: "invalid_cursor" } });
      }
    });
  });

  it("leaves out an entry it cannot read without ending the paging", async () => {
    fakeActivityTable({
      entries: [
        activityEntryRow("unreadable", {
          type: "feedback.teleported",
          createdAt: "2026-11-04T10:02:00.000Z",
        }),
        activityEntryRow("readable", { createdAt: "2026-11-04T10:01:00.000Z" }),
      ],
    });

    const first = await list("?limit=1");
    expect(first.body.data).toEqual([]);
    expect(first.body.next_cursor).not.toBeNull();

    const second = await list(`?limit=1&cursor=${first.body.next_cursor}`);
    expect(ids(second.body)).toEqual(["readable"]);
  });

  it("answers an empty list when nothing happened", async () => {
    expect(await list()).toEqual({
      status: 200,
      body: { data: [], next_cursor: null },
    });
  });

  it("answers 400 to an unknown query parameter", async () => {
    expect((await list("?feedbacks=feedback_1")).status).toBe(400);
  });

  it("answers 403 insufficient_scope to a token without feedbacks:read", async () => {
    seedApiTokenScopes(["comments:read"]);

    expect(await list()).toMatchObject({
      status: 403,
      body: { code: "insufficient_scope" },
    });
    expect(apiV2Prisma.activityEntry.findMany).not.toHaveBeenCalled();
  });
});
