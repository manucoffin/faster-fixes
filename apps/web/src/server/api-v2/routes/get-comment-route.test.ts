import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  commentRow,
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

type StoredComment = ReturnType<typeof commentRow> & { projectId: string };

/**
 * Stands in for Postgres: answers the Comment only when the service's `where`
 * (id, Feedback, the Feedback's covered Projects) lets it through.
 */
function seedComment(row: StoredComment) {
  apiV2Prisma.comment.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: {
        id: string;
        feedbackId: string;
        feedback: { projectId: { in: string[] } };
      };
    }) =>
      where.id === row.id &&
      where.feedbackId === row.feedbackId &&
      where.feedback.projectId.in.includes(row.projectId)
        ? row
        : null,
  );
}

function stored(
  overrides: Parameters<typeof commentRow>[1] = {},
  projectId = PROJECT_ID,
): StoredComment {
  return { ...commentRow("comment_1", overrides), projectId };
}

async function read(feedbackId = FEEDBACK_ID, commentId = "comment_1") {
  const response = await apiV2App.fetch(
    apiV2Request(`/feedbacks/${feedbackId}/comments/${commentId}`),
  );
  return {
    status: response.status,
    body: (await response.json()) as { author?: unknown },
  };
}

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["comments:read"]);
  seedComment(stored());
});

describe("GET /api/v2/feedbacks/{id}/comments/{comment_id}", () => {
  it("answers the Comment, its author a Member by their current name", async () => {
    seedComment(stored({ editedAt: "2026-11-04T11:00:00.000Z" }));

    expect(await read()).toEqual({
      status: 200,
      body: {
        id: "comment_1",
        feedback_id: FEEDBACK_ID,
        visibility: "internal",
        body: "Comment comment_1",
        author: {
          type: "user",
          user: { id: "user_1", name: "Alex Martin" },
          client: null,
        },
        attachments: [],
        edited_at: "2026-11-04T11:00:00.000Z",
        notified_at: null,
        created_at: "2026-11-04T10:00:00.000Z",
        updated_at: "2026-11-04T10:00:00.000Z",
      },
    });
  });

  it("names the MCP client a Member wrote through", async () => {
    seedComment(
      stored({
        author: {
          kind: "user",
          id: "user_1",
          name: "Alex Martin",
          isMember: true,
          clientName: "Claude Code",
        },
      }),
    );

    expect((await read()).body.author).toEqual({
      type: "user",
      user: { id: "user_1", name: "Alex Martin" },
      client: { name: "Claude Code" },
    });
  });

  it("publishes notified_at once the Reviewer notification carrying a Reply left", async () => {
    seedComment(
      stored({
        visibility: "reviewer",
        notifiedAt: "2026-11-04T10:12:30.000Z",
      }),
    );

    expect((await read()).body).toMatchObject({
      visibility: "reviewer",
      notified_at: "2026-11-04T10:12:30.000Z",
    });
  });

  it.each([
    ["an Internal note", { visibility: "internal" as const }],
    [
      "a Reply of the Reviewer",
      {
        visibility: "reviewer" as const,
        author: { kind: "reviewer" as const, id: "reviewer_1", name: "Dana" },
      },
    ],
    ["a Reply not emailed", { visibility: "reviewer" as const }],
  ])("publishes notified_at: null on %s", async (_case, overrides) => {
    seedComment(stored(overrides));

    expect((await read()).body).toMatchObject({ notified_at: null });
  });

  it("publishes a Comment written through a token with author.type api", async () => {
    seedComment(
      stored({ author: { kind: "api", id: "token_9", name: "Release bot" } }),
    );

    expect((await read()).body.author).toEqual({
      type: "api",
      token: { id: "token_9", name: "Release bot" },
    });
  });

  it("publishes id null and the kept name once the author is gone", async () => {
    seedComment(
      stored({ author: { kind: "api", id: null, name: "Release bot" } }),
    );
    expect((await read()).body.author).toEqual({
      type: "api",
      token: { id: null, name: "Release bot (kept)" },
    });

    seedComment(
      stored({
        author: {
          kind: "user",
          id: null,
          name: "Deleted user",
          isMember: false,
        },
      }),
    );
    expect((await read()).body.author).toEqual({
      type: "user",
      user: { id: null, name: "Deleted user (kept)" },
      client: null,
    });
  });

  it("names a Member who left the Organization by the kept name", async () => {
    seedComment(
      stored({
        author: {
          kind: "user",
          id: "user_1",
          name: "Alex Renamed",
          isMember: false,
        },
      }),
    );

    expect((await read()).body.author).toEqual({
      type: "user",
      user: { id: "user_1", name: "Alex Renamed (kept)" },
      client: null,
    });
  });

  it("answers 404 to a Comment of another Feedback", async () => {
    seedComment(stored({ feedbackId: "feedback_2" }));

    expect(await read()).toMatchObject({
      status: 404,
      body: { code: "not_found" },
    });
  });

  it("answers 404 to a Feedback outside the token's coverage or of another Organization", async () => {
    seedComment(stored({}, OTHER_PROJECT_ID));
    seedApiToken({
      ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["comments:read"],
    });
    expect((await read()).status).toBe(404);

    seedComment(stored({}, "project_of_another_org"));
    expect((await read()).status).toBe(404);
  });

  it("answers 403 insufficient_scope to a token without comments:read", async () => {
    seedApiTokenScopes(["feedbacks:read", "comments:write"]);

    expect(await read()).toMatchObject({
      status: 403,
      body: { code: "insufficient_scope" },
    });
    expect(apiV2Prisma.comment.findFirst).not.toHaveBeenCalled();
  });
});
