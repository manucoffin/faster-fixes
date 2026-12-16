import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  feedbackRow,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
  seedFeedbacks,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(async () => "https://assets.example.test/signed"),
}));

const { apiV2App } = await import("../app");

type ListBody = {
  data: { id: string; status: string; project: { id: string } }[];
  next_cursor: string | null;
};

async function list(query = "") {
  const response = await apiV2App.fetch(apiV2Request(`/feedbacks${query}`));
  return { response, body: (await response.json()) as ListBody };
}

async function problemCode(query: string) {
  const response = await apiV2App.fetch(apiV2Request(`/feedbacks${query}`));
  const body = (await response.json()) as {
    code: string;
    errors?: { pointer: string }[];
  };
  return { status: response.status, ...body };
}

const ids = (body: ListBody) => body.data.map(({ id }) => id);

beforeEach(() => {
  resetApiV2Doubles();
});

describe("GET /api/v2/feedbacks", () => {
  it("answers { data, next_cursor } newest first, with no total count", async () => {
    seedFeedbacks([
      feedbackRow("a", { createdAt: "2026-11-01T00:00:00.000Z" }),
      feedbackRow("b", { createdAt: "2026-11-03T00:00:00.000Z" }),
      feedbackRow("c", { createdAt: "2026-11-02T00:00:00.000Z" }),
    ]);

    const { response, body } = await list();

    expect(response.status).toBe(200);
    expect(Object.keys(body)).toEqual(["data", "next_cursor"]);
    expect(ids(body)).toEqual(["b", "c", "a"]);
    expect(body.next_cursor).toBeNull();
    expect(body.data[0]).toMatchObject({
      description: "Feedback b",
      project: { id: PROJECT_ID, name: "Marketing site" },
    });
  });

  it("asks for 50 by default and coerces a limit above 100 down to 100", async () => {
    await list();
    expect(apiV2Prisma.feedback.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 51 }),
    );

    const { response } = await list("?limit=500");
    expect(response.status).toBe(200);
    expect(apiV2Prisma.feedback.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 101 }),
    );
  });

  it("refuses a limit below 1 or not a number", async () => {
    expect((await problemCode("?limit=0")).status).toBe(400);
    expect(await problemCode("?limit=many")).toMatchObject({
      status: 400,
      code: "validation_failed",
      errors: [expect.objectContaining({ pointer: "?limit" })],
    });
  });

  it("pages through rows sharing a timestamp without skipping or repeating one", async () => {
    const at = "2026-11-04T09:00:00.000Z";
    seedFeedbacks(
      ["e", "b", "d", "a", "c"].map((id) => feedbackRow(id, { createdAt: at })),
    );

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const { body }: { body: ListBody } = await list(
        `?limit=2${cursor ? `&cursor=${cursor}` : ""}`,
      );
      seen.push(...ids(body));
      cursor = body.next_cursor;
    } while (cursor);

    expect(seen).toEqual(["e", "d", "c", "b", "a"]);
  });

  it("sorts by updated_at ascending and tie-breaks by id in the same direction", async () => {
    seedFeedbacks([
      feedbackRow("b", { updatedAt: "2026-11-02T00:00:00.000Z" }),
      feedbackRow("a", { updatedAt: "2026-11-02T00:00:00.000Z" }),
      feedbackRow("c", { updatedAt: "2026-11-01T00:00:00.000Z" }),
    ]);

    const first = await list("?sort=updated_at&limit=2");
    expect(ids(first.body)).toEqual(["c", "a"]);

    const second = await list(
      `?sort=updated_at&limit=2&cursor=${first.body.next_cursor}`,
    );
    expect(ids(second.body)).toEqual(["b"]);
    expect(second.body.next_cursor).toBeNull();
  });

  it("refuses an unknown sort", async () => {
    expect((await problemCode("?sort=title")).status).toBe(400);
  });

  describe("invalid_cursor", () => {
    async function firstCursor(query = "") {
      seedFeedbacks([
        feedbackRow("a", { createdAt: "2026-11-01T00:00:00.000Z" }),
        feedbackRow("b", { createdAt: "2026-11-02T00:00:00.000Z" }),
      ]);
      const { body } = await list(`?limit=1${query}`);
      return body.next_cursor ?? "";
    }

    it("answers 400 to a cursor reused with other filters", async () => {
      const cursor = await firstCursor("&status=new");

      expect(
        await problemCode(`?limit=1&status=resolved&cursor=${cursor}`),
      ).toMatchObject({ status: 400, code: "invalid_cursor" });
    });

    it("answers 400 to a cursor reused with another reviewer filter", async () => {
      const cursor = await firstCursor("&reviewer=reviewer_1");

      expect(
        await problemCode(`?limit=1&reviewer=reviewer_2&cursor=${cursor}`),
      ).toMatchObject({ status: 400, code: "invalid_cursor" });
    });

    it("answers 400 to a cursor reused with another sort", async () => {
      const cursor = await firstCursor();

      expect(
        await problemCode(`?sort=created_at&cursor=${cursor}`),
      ).toMatchObject({ status: 400, code: "invalid_cursor" });
    });

    it("answers 400 to an unreadable cursor", async () => {
      expect(await problemCode("?cursor=not-a-cursor")).toMatchObject({
        status: 400,
        code: "invalid_cursor",
      });
    });

    it("accepts the cursor with the same filters in another order and another limit", async () => {
      const cursor = await firstCursor("&status=new,resolved");

      const { response } = await list(
        `?status=resolved,new&limit=10&cursor=${cursor}`,
      );
      expect(response.status).toBe(200);
    });
  });

  describe("filters", () => {
    beforeEach(() => {
      seedFeedbacks([
        feedbackRow("new_1", { status: "new" }),
        feedbackRow("progress_1", { status: "in_progress" }),
        feedbackRow("resolved_1", { status: "resolved" }),
        feedbackRow("other_project", { projectId: OTHER_PROJECT_ID }),
        feedbackRow("on_video", { pageUrl: null, videoId: "video_1" }),
        feedbackRow("on_home", { pageUrl: "https://client.test/" }),
      ]);
    });

    it("takes several Statuses separated by commas", async () => {
      const { body } = await list("?status=new,in_progress&sort=created_at");

      expect(ids(body).sort()).toEqual(
        ["new_1", "on_home", "on_video", "other_project", "progress_1"].sort(),
      );
      expect(body.data.every(({ status }) => status !== "resolved")).toBe(true);
    });

    it("refuses a Status that does not exist, `closed` included", async () => {
      expect(await problemCode("?status=new,closed")).toMatchObject({
        status: 400,
        code: "validation_failed",
      });
    });

    it("narrows to the Projects named by internal id", async () => {
      const { body } = await list(`?project=${OTHER_PROJECT_ID}`);

      expect(ids(body)).toEqual(["other_project"]);
    });

    it("does not accept a Project's public id", async () => {
      const { body } = await list("?project=proj_public_2");

      expect(ids(body)).toEqual([]);
    });

    it("narrows to page URLs and to Videos", async () => {
      expect(ids((await list("?page_url=https://client.test/")).body)).toEqual([
        "on_home",
      ]);
      expect(ids((await list("?video=video_1")).body)).toEqual(["on_video"]);
    });

    it("narrows to the Feedback of one or several Reviewers", async () => {
      seedFeedbacks([
        feedbackRow("by_dana"),
        feedbackRow("by_sam", { reviewerId: "reviewer_2" }),
        feedbackRow("by_lee", { reviewerId: "reviewer_3" }),
      ]);

      expect(ids((await list("?reviewer=reviewer_2")).body)).toEqual([
        "by_sam",
      ]);
      expect(
        ids((await list("?reviewer=reviewer_1,reviewer_3")).body).sort(),
      ).toEqual(["by_dana", "by_lee"]);
    });

    it("combines reviewer with the other filters", async () => {
      seedFeedbacks([
        feedbackRow("dana_new"),
        feedbackRow("dana_resolved", { status: "resolved" }),
        feedbackRow("sam_new", { reviewerId: "reviewer_2" }),
      ]);

      expect(ids((await list("?reviewer=reviewer_1&status=new")).body)).toEqual(
        ["dana_new"],
      );
    });

    it("answers 400 to video together with page_url", async () => {
      expect(
        await problemCode("?video=video_1&page_url=https://client.test/"),
      ).toMatchObject({
        status: 400,
        errors: [expect.objectContaining({ pointer: "?video" })],
      });
    });

    it("answers 400 naming an unknown query parameter", async () => {
      expect(await problemCode("?stauts=new")).toMatchObject({
        status: 400,
        code: "validation_failed",
        errors: [
          expect.objectContaining({
            pointer: "?stauts",
            code: "unknown_field",
          }),
        ],
      });
    });
  });

  describe("Project coverage", () => {
    beforeEach(() => {
      seedFeedbacks([
        feedbackRow("covered"),
        feedbackRow("uncovered", { projectId: OTHER_PROJECT_ID }),
        feedbackRow("another_org", { projectId: "project_of_another_org" }),
      ]);
      seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));
    });

    it("lists the covered Projects only without a project filter", async () => {
      expect(ids((await list()).body)).toEqual(["covered"]);
    });

    it("adds nothing for a Reviewer outside the coverage", async () => {
      seedFeedbacks([
        feedbackRow("covered"),
        feedbackRow("uncovered", {
          projectId: OTHER_PROJECT_ID,
          reviewerId: "reviewer_elsewhere",
        }),
      ]);

      expect(
        ids((await list("?reviewer=reviewer_1,reviewer_elsewhere")).body),
      ).toEqual(["covered"]);
      expect(ids((await list("?reviewer=reviewer_elsewhere")).body)).toEqual(
        [],
      );
    });

    it("never widens to a Project outside the coverage asked for by id", async () => {
      expect(ids((await list(`?project=${OTHER_PROJECT_ID}`)).body)).toEqual(
        [],
      );
      expect(ids((await list("?project=project_of_another_org")).body)).toEqual(
        [],
      );
    });
  });

  it("returns the page as Markdown, still paginated", async () => {
    seedFeedbacks([
      feedbackRow("a", { createdAt: "2026-11-01T00:00:00.000Z" }),
      feedbackRow("b", { createdAt: "2026-11-02T00:00:00.000Z" }),
    ]);

    const response = await apiV2App.fetch(
      apiV2Request("/feedbacks?format=markdown&limit=1"),
    );
    const markdown = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe(
      "text/markdown; charset=utf-8",
    );
    expect(markdown).toContain("Feedback b");
    expect(markdown).not.toContain("Feedback a");
    expect(markdown).toMatch(/cursor=\S+/);
  });

  it("names each Feedback's Project and Reviewer in Markdown, and Awaiting reply", async () => {
    seedFeedbacks([
      feedbackRow("a", {
        projectId: OTHER_PROJECT_ID,
        createdAt: "2026-11-01T00:00:00.000Z",
      }),
      feedbackRow("b", {
        createdAt: "2026-11-02T00:00:00.000Z",
        awaitingReplySince: "2026-11-03T00:00:00.000Z",
      }),
    ]);

    const response = await apiV2App.fetch(
      apiV2Request("/feedbacks?format=markdown"),
    );
    const [first, second] = (await response.text()).split("\n\n---\n\n");

    expect(first).toContain(
      [
        `**Project:** Marketing site (\`${PROJECT_ID}\`)`,
        "**Reviewer:** `Dana`",
        "**Awaiting reply:** since 2026-11-03T00:00:00.000Z",
      ].join("\n"),
    );
    expect(second).toContain(`**Project:** Shop (\`${OTHER_PROJECT_ID}\`)`);
    expect(second).not.toContain("Awaiting reply");
  });

  it("answers 403 insufficient_scope to a token without feedbacks:read", async () => {
    seedApiTokenScopes(["feedbacks:write"]);

    expect(await problemCode("")).toMatchObject({
      status: 403,
      code: "insufficient_scope",
    });
    expect(apiV2Prisma.feedback.findMany).not.toHaveBeenCalled();
  });

  describe("Awaiting reply", () => {
    const rows = () => [
      feedbackRow("a", { awaitingReplySince: "2026-11-05T00:00:00.000Z" }),
      feedbackRow("b"),
      feedbackRow("c", { awaitingReplySince: "2026-11-03T00:00:00.000Z" }),
      feedbackRow("d"),
      feedbackRow("e", { awaitingReplySince: "2026-11-04T00:00:00.000Z" }),
    ];

    it("publishes awaiting_reply and awaiting_reply_since on each Feedback", async () => {
      seedFeedbacks(rows());

      const { body } = await list("?sort=created_at");

      expect(body.data.find(({ id }) => id === "a")).toMatchObject({
        awaiting_reply: true,
        awaiting_reply_since: "2026-11-05T00:00:00.000Z",
      });
      expect(body.data.find(({ id }) => id === "b")).toMatchObject({
        awaiting_reply: false,
        awaiting_reply_since: null,
      });
    });

    it("keeps only the Feedback Awaiting reply with awaiting_reply=true", async () => {
      seedFeedbacks(rows());

      const { body } = await list("?awaiting_reply=true&sort=created_at");

      expect(ids(body).sort()).toEqual(["a", "c", "e"]);
    });

    it("keeps the others with awaiting_reply=false", async () => {
      seedFeedbacks(rows());

      const { body } = await list("?awaiting_reply=false&sort=created_at");

      expect(ids(body).sort()).toEqual(["b", "d"]);
    });

    it("answers 400 to awaiting_reply other than true or false", async () => {
      expect(await problemCode("?awaiting_reply=yes")).toMatchObject({
        status: 400,
        code: "validation_failed",
      });
    });

    it("sorts by the longest wait first, the Feedback not Awaiting reply last", async () => {
      seedFeedbacks(rows());

      const { body } = await list("?sort=awaiting_reply_since");

      expect(ids(body)).toEqual(["c", "e", "a", "b", "d"]);
    });

    it("sorts by the shortest wait first, the Feedback not Awaiting reply still last", async () => {
      seedFeedbacks(rows());

      const { body } = await list("?sort=-awaiting_reply_since");

      expect(ids(body)).toEqual(["a", "e", "c", "d", "b"]);
    });

    it("pages through both directions with cursors, across the undated Feedback", async () => {
      for (const [sort, expected] of [
        ["awaiting_reply_since", ["c", "e", "a", "b", "d"]],
        ["-awaiting_reply_since", ["a", "e", "c", "d", "b"]],
      ] as const) {
        seedFeedbacks(rows());
        const seen: string[] = [];
        let cursor: string | null = null;
        do {
          const query = `?sort=${sort}&limit=2${cursor ? `&cursor=${cursor}` : ""}`;
          const { response, body } = await list(query);
          expect(response.status).toBe(200);
          seen.push(...ids(body));
          cursor = body.next_cursor;
        } while (cursor);

        expect(seen).toEqual(expected);
      }
    });

    it("refuses a cursor issued for another awaiting_reply filter", async () => {
      seedFeedbacks(rows());
      const { body } = await list("?awaiting_reply=true&limit=1");

      expect(
        await problemCode(
          `?awaiting_reply=false&limit=1&cursor=${body.next_cursor}`,
        ),
      ).toMatchObject({ status: 400, code: "invalid_cursor" });
    });
  });

  describe("triage fields", () => {
    const BUG = { id: "label_bug", name: "Bug" };
    const CHECKOUT = { id: "label_checkout", name: "Checkout" };
    const COPY = { id: "label_copy", name: "Copy" };
    const ALEX = { id: "member_alex", name: "Alex" };
    const SAM = { id: "member_sam", name: "Sam" };

    // Priorities as stored: 1 low to 4 urgent.
    const rows = () => [
      feedbackRow("urgent_due_10", {
        priority: 4,
        dueDate: "2026-12-10",
        assignee: ALEX,
        labels: [BUG, CHECKOUT],
      }),
      feedbackRow("low_due_20", {
        priority: 1,
        dueDate: "2026-12-20",
        assignee: SAM,
        labels: [BUG],
      }),
      feedbackRow("high_due_16", {
        priority: 3,
        dueDate: "2026-12-16",
        labels: [CHECKOUT, COPY],
      }),
      feedbackRow("untriaged_a"),
      feedbackRow("medium_undated", { priority: 2, assignee: ALEX }),
      feedbackRow("untriaged_b"),
    ];

    async function readAll(query: string) {
      const seen: string[] = [];
      let cursor: string | null = null;
      do {
        const { response, body }: { response: Response; body: ListBody } =
          await list(`${query}&limit=2${cursor ? `&cursor=${cursor}` : ""}`);
        expect(response.status).toBe(200);
        seen.push(...ids(body));
        cursor = body.next_cursor;
      } while (cursor);
      return seen;
    }

    beforeEach(() => {
      seedFeedbacks(rows());
    });

    it("narrows to the Feedback of one Member, or of nobody with none", async () => {
      expect(
        ids((await list(`?assignee=${ALEX.id}&sort=created_at`)).body).sort(),
      ).toEqual(["medium_undated", "urgent_due_10"]);
      expect(
        ids((await list("?assignee=none&sort=created_at")).body).sort(),
      ).toEqual(["high_due_16", "untriaged_a", "untriaged_b"]);
    });

    it("requires every Label given, not any of them", async () => {
      expect(ids((await list(`?label=${BUG.id}`)).body).sort()).toEqual([
        "low_due_20",
        "urgent_due_10",
      ]);
      expect(ids((await list(`?label=${BUG.id},${CHECKOUT.id}`)).body)).toEqual(
        ["urgent_due_10"],
      );
    });

    it("matches nothing for an unknown Member or Label, without an error", async () => {
      const member = await list("?assignee=member_elsewhere");
      expect(member.response.status).toBe(200);
      expect(ids(member.body)).toEqual([]);

      const label = await list(`?label=${BUG.id},label_elsewhere`);
      expect(label.response.status).toBe(200);
      expect(ids(label.body)).toEqual([]);
    });

    it("takes several Priorities, any of, none included", async () => {
      expect(ids((await list("?priority=urgent,high")).body).sort()).toEqual([
        "high_due_16",
        "urgent_due_10",
      ]);
      expect(ids((await list("?priority=low,none")).body).sort()).toEqual([
        "low_due_20",
        "untriaged_a",
        "untriaged_b",
      ]);
    });

    it("answers 400 on the parameter to an unknown Priority", async () => {
      expect(await problemCode("?priority=high,critical")).toMatchObject({
        status: 400,
        code: "validation_failed",
        errors: [expect.objectContaining({ pointer: "?priority.1" })],
      });
    });

    it("excludes the given days, and never matches a Feedback with no due date", async () => {
      expect(ids((await list("?due_before=2026-12-16")).body)).toEqual([
        "urgent_due_10",
      ]);
      expect(ids((await list("?due_after=2026-12-16")).body)).toEqual([
        "low_due_20",
      ]);
      expect(
        ids((await list("?due_after=2026-12-09&due_before=2026-12-20")).body),
      ).toEqual(expect.arrayContaining(["urgent_due_10", "high_due_16"]));
      expect(
        ids((await list("?due_after=2026-12-09&due_before=2026-12-20")).body),
      ).toHaveLength(2);
    });

    it("answers 400 on the parameter to an impossible date or a time", async () => {
      for (const query of [
        "?due_before=2026-02-30",
        "?due_after=2026-12-16T00:00:00Z",
      ]) {
        const parameter = query.slice(0, query.indexOf("="));
        expect(await problemCode(query)).toMatchObject({
          status: 400,
          code: "validation_failed",
          errors: [expect.objectContaining({ pointer: parameter })],
        });
      }
    });

    it("combines the triage filters with the Status", async () => {
      seedFeedbacks([
        ...rows(),
        feedbackRow("resolved_late", {
          status: "resolved",
          dueDate: "2026-12-01",
        }),
      ]);

      expect(
        ids((await list("?due_before=2026-12-16&status=new,in_progress")).body),
      ).toEqual(["urgent_due_10"]);
    });

    it("sorts the most urgent first with -priority, the Feedback with no Priority last", async () => {
      const { body } = await list("?sort=-priority");

      expect(ids(body)).toEqual([
        "urgent_due_10",
        "high_due_16",
        "medium_undated",
        "low_due_20",
        "untriaged_b",
        "untriaged_a",
      ]);
    });

    it("sorts the least urgent first with priority, the Feedback with no Priority still last", async () => {
      const { body } = await list("?sort=priority");

      expect(ids(body)).toEqual([
        "low_due_20",
        "medium_undated",
        "high_due_16",
        "urgent_due_10",
        "untriaged_a",
        "untriaged_b",
      ]);
    });

    it("sorts the closest due date first, the Feedback with no due date last in both directions", async () => {
      expect(ids((await list("?sort=due_date")).body)).toEqual([
        "urgent_due_10",
        "high_due_16",
        "low_due_20",
        "medium_undated",
        "untriaged_a",
        "untriaged_b",
      ]);
      expect(ids((await list("?sort=-due_date")).body)).toEqual([
        "low_due_20",
        "high_due_16",
        "urgent_due_10",
        "untriaged_b",
        "untriaged_a",
        "medium_undated",
      ]);
    });

    it("pages through both sorts in both directions, across the Feedback with no value", async () => {
      for (const sort of ["priority", "-priority", "due_date", "-due_date"]) {
        seedFeedbacks(rows());
        const whole = ids((await list(`?sort=${sort}`)).body);

        expect(await readAll(`?sort=${sort}`)).toEqual(whole);
      }
    });

    it("carries no stored number in the cursor", async () => {
      const { body } = await list("?sort=-priority&limit=1");
      const payload = JSON.parse(
        Buffer.from(body.next_cursor ?? "", "base64url").toString("utf8"),
      ) as { v: string };

      expect(payload.v).toBe("urgent");
    });

    it("answers invalid_cursor to a cursor sent with other values of the triage filters", async () => {
      for (const [first, second] of [
        [`assignee=${ALEX.id}`, "assignee=none"],
        [`label=${BUG.id}`, `label=${BUG.id},${CHECKOUT.id}`],
        ["priority=high,urgent", "priority=urgent"],
        ["due_before=2026-12-20", "due_before=2026-12-21"],
        ["due_after=2026-12-01", "due_after=2026-12-02"],
        ["sort=priority", "sort=due_date"],
      ]) {
        seedFeedbacks(rows());
        const { body } = await list(`?${first}&limit=1`);
        expect(body.next_cursor).not.toBeNull();

        expect(
          await problemCode(`?${second}&limit=1&cursor=${body.next_cursor}`),
        ).toMatchObject({ status: 400, code: "invalid_cursor" });
      }
    });
  });
});
