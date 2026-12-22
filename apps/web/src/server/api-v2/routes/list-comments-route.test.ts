import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  commentRow,
  fakeKeysetFindMany,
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

const FEEDBACK_ID = "feedback_1";

/**
 * Stands in for Postgres: answers the Feedback only when the service's
 * `where` (id, covered Projects) lets it through.
 */
function seedFeedback(projectId = PROJECT_ID) {
  apiV2Prisma.feedback.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { id: string; projectId: { in: string[] } };
    }) =>
      where.id === FEEDBACK_ID && where.projectId.in.includes(projectId)
        ? { id: FEEDBACK_ID }
        : null,
  );
}

function seedComments(rows: ReturnType<typeof commentRow>[]) {
  apiV2Prisma.comment.findMany.mockImplementation(fakeKeysetFindMany(rows));
}

type ListBody = {
  data: { id: string; visibility: string }[];
  next_cursor: string | null;
};

async function list(query = "", feedbackId = FEEDBACK_ID) {
  const response = await apiV2App.fetch(
    apiV2Request(`/feedbacks/${feedbackId}/comments${query}`),
  );
  return { status: response.status, body: (await response.json()) as ListBody };
}

const ids = (body: ListBody) => body.data.map(({ id }) => id);

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["comments:read"]);
  seedFeedback();
  seedComments([
    commentRow("b", { createdAt: "2026-11-04T10:02:00.000Z" }),
    commentRow("a", {
      createdAt: "2026-11-04T10:01:00.000Z",
      visibility: "reviewer",
      author: { kind: "reviewer", id: "reviewer_1", name: "Dana" },
    }),
    commentRow("c", {
      createdAt: "2026-11-04T10:03:00.000Z",
      visibility: "reviewer",
    }),
    commentRow("elsewhere", { feedbackId: "feedback_2" }),
  ]);
});

describe("GET /api/v2/feedbacks/{id}/comments", () => {
  it("answers both visibilities oldest first, in the Comment schema", async () => {
    const { status, body } = await list();

    expect(status).toBe(200);
    expect(ids(body)).toEqual(["a", "b", "c"]);
    expect(body.next_cursor).toBeNull();
    expect(body.data[0]).toEqual({
      id: "a",
      feedback_id: FEEDBACK_ID,
      visibility: "reviewer",
      body: "Comment a",
      author: {
        type: "reviewer",
        reviewer: { id: "reviewer_1", name: "Dana" },
      },
      attachments: [],
      edited_at: null,
      notified_at: null,
      created_at: "2026-11-04T10:01:00.000Z",
      updated_at: "2026-11-04T10:01:00.000Z",
    });
  });

  it("reads newest first with -created_at", async () => {
    expect(ids((await list("?sort=-created_at")).body)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });

  it("filters by visibility", async () => {
    expect(ids((await list("?visibility=internal")).body)).toEqual(["b"]);
    expect(ids((await list("?visibility=reviewer")).body)).toEqual(["a", "c"]);
    expect((await list("?visibility=public")).status).toBe(400);
  });

  it("pages with a cursor, valid only for the filter and sort it was issued for", async () => {
    const first = await list("?limit=2");
    expect(ids(first.body)).toEqual(["a", "b"]);
    const cursor = first.body.next_cursor;
    expect(cursor).toEqual(expect.any(String));

    const second = await list(`?limit=2&cursor=${cursor}`);
    expect(ids(second.body)).toEqual(["c"]);
    expect(second.body.next_cursor).toBeNull();

    const reused = await list(`?limit=2&sort=-created_at&cursor=${cursor}`);
    expect(reused.status).toBe(400);
    expect(reused.body).toMatchObject({ code: "invalid_cursor" });
  });

  it("answers 404 to a Feedback outside the token's coverage or of another Organization", async () => {
    seedFeedback(OTHER_PROJECT_ID);
    seedApiToken({
      ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["comments:read"],
    });
    expect(await list()).toMatchObject({
      status: 404,
      body: { code: "not_found" },
    });

    seedFeedback("project_of_another_org");
    expect((await list()).status).toBe(404);
    expect(apiV2Prisma.comment.findMany).not.toHaveBeenCalled();
  });

  it("answers 403 insufficient_scope to a token without comments:read", async () => {
    seedApiTokenScopes(["feedbacks:read"]);

    expect(await list()).toMatchObject({
      status: 403,
      body: { code: "insufficient_scope" },
    });
    expect(apiV2Prisma.comment.findMany).not.toHaveBeenCalled();
  });
});
