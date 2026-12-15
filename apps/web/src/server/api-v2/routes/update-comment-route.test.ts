import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  commentRow,
  commentRows,
  fakeCommentTable,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const FEEDBACK_ID = "feedback_1";

type Author = Parameters<typeof commentRow>[1] extends infer O
  ? O extends { author?: infer A }
    ? A
    : never
  : never;

const OWN_TOKEN: Author = { kind: "api", id: API_TOKEN_ID, name: "Bot" };

function seedComment(
  author: Author,
  { feedbackId = FEEDBACK_ID, projectId = PROJECT_ID } = {},
) {
  commentRows.push({
    ...commentRow("comment_1", { feedbackId, author }),
    projectId,
  });
}

function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function patch(
  body: unknown,
  {
    feedbackId = FEEDBACK_ID,
    contentType = "application/merge-patch+json",
  } = {},
) {
  return apiV2App.request(
    apiV2Request(`/feedbacks/${feedbackId}/comments/comment_1`, {
      method: "PATCH",
      body,
      contentType,
    }),
  );
}

type ResponseBody = Record<string, unknown> & { code: string };

beforeEach(() => {
  resetApiV2Doubles();
  fakeCommentTable({ [FEEDBACK_ID]: PROJECT_ID, feedback_2: PROJECT_ID });
  apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "Release bot" });
  seedToken(["comments:write"]);
});

describe("PATCH /api/v2/feedbacks/{id}/comments/{comment_id}", () => {
  it("replaces the body of a Comment the token wrote and marks it edited", async () => {
    seedComment(OWN_TOKEN);

    const response = await patch({ body: "Deployed in 2.4.1." });

    expect(response.status).toBe(200);
    const comment = (await response.json()) as ResponseBody;
    expect(comment).toMatchObject({
      id: "comment_1",
      body: "Deployed in 2.4.1.",
      visibility: "internal",
    });
    expect(comment.edited_at).toEqual(expect.any(String));
  });

  it("accepts `application/json` as well", async () => {
    seedComment(OWN_TOKEN);

    const response = await patch(
      { body: "Deployed." },
      { contentType: "application/json" },
    );

    expect(response.status).toBe(200);
  });

  it.each<[string, Author]>([
    [
      "a Member",
      { kind: "user", id: "user_1", name: "Alex Martin", isMember: true },
    ],
    ["another token", { kind: "api", id: "token_2", name: "Other bot" }],
    ["the Reviewer", { kind: "reviewer", id: "reviewer_1", name: "Dana" }],
  ])(
    "answers 403 `not_comment_author` for a Comment written by %s",
    async (_case, author) => {
      seedComment(author);

      const response = await patch({ body: "Rewritten." });

      expect(response.status).toBe(403);
      expect(((await response.json()) as ResponseBody).code).toBe(
        "not_comment_author",
      );
      expect(commentRows[0]?.body).toBe("Comment comment_1");
    },
  );

  it.each([
    ["`visibility`", { visibility: "reviewer" }],
    ["`visibility` beside `body`", { body: "Hi.", visibility: "reviewer" }],
    ["a blank body", { body: "  " }],
  ])("answers 400 for %s", async (_case, body) => {
    seedComment(OWN_TOKEN);

    const response = await patch(body);

    expect(response.status).toBe(400);
    expect(apiV2Prisma.comment.update).not.toHaveBeenCalled();
  });

  it("answers 404 for a Comment of another Feedback", async () => {
    seedComment(OWN_TOKEN, { feedbackId: "feedback_2" });

    const response = await patch({ body: "Rewritten." });

    expect(response.status).toBe(404);
  });

  it("answers 404 for a Comment of a Project the token does not cover", async () => {
    seedComment(OWN_TOKEN, { projectId: OTHER_PROJECT_ID });
    seedToken(["comments:write"], [PROJECT_ID]);

    const response = await patch({ body: "Rewritten." });

    expect(response.status).toBe(404);
  });

  it("refuses a token without `comments:write`", async () => {
    seedComment(OWN_TOKEN);
    seedToken(["comments:read"]);

    const response = await patch({ body: "Rewritten." });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "insufficient_scope",
    );
  });
});
