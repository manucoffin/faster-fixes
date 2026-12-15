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

function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

function remove(feedbackId = FEEDBACK_ID) {
  return apiV2App.request(
    apiV2Request(`/feedbacks/${feedbackId}/comments/comment_1`, {
      method: "DELETE",
    }),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  fakeCommentTable({ [FEEDBACK_ID]: PROJECT_ID });
  apiV2Prisma.agentToken.findUnique.mockResolvedValue({
    name: "Moderation bot",
  });
  seedToken(["comments:write"]);
});

describe("DELETE /api/v2/feedbacks/{id}/comments/{comment_id}", () => {
  it("deletes a Reviewer's Reply the token did not write, records it in the Activity, and a second call answers 404", async () => {
    commentRows.push({
      ...commentRow("comment_1", {
        visibility: "reviewer",
        author: { kind: "reviewer", id: "reviewer_1", name: "Dana" },
      }),
      projectId: PROJECT_ID,
    });

    const first = await remove();

    expect(first.status).toBe(204);
    expect(await first.text()).toBe("");
    expect(commentRows).toHaveLength(0);
    expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: FEEDBACK_ID,
        type: "feedback.comment_deleted",
        data: {
          visibility: "reviewer",
          author: { kind: "reviewer", id: "reviewer_1", name: "Dana (kept)" },
        },
        actorKind: "api",
        actorTokenId: API_TOKEN_ID,
        actorName: "Moderation bot",
      }) as unknown,
    });

    const second = await remove();
    expect(second.status).toBe(404);
  });

  it("deletes a Comment written by a Member", async () => {
    commentRows.push({ ...commentRow("comment_1"), projectId: PROJECT_ID });

    const response = await remove();

    expect(response.status).toBe(204);
    expect(commentRows).toHaveLength(0);
  });

  it("answers 404 for a Comment of another Feedback", async () => {
    commentRows.push({
      ...commentRow("comment_1", { feedbackId: "feedback_2" }),
      projectId: PROJECT_ID,
    });

    const response = await remove();

    expect(response.status).toBe(404);
    expect(commentRows).toHaveLength(1);
  });

  it("answers 404 for a Comment of a Project the token does not cover", async () => {
    commentRows.push({
      ...commentRow("comment_1"),
      projectId: OTHER_PROJECT_ID,
    });
    seedToken(["comments:write"], [PROJECT_ID]);

    const response = await remove();

    expect(response.status).toBe(404);
    expect(commentRows).toHaveLength(1);
    expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
  });

  it("refuses a token without `comments:write`", async () => {
    commentRows.push({ ...commentRow("comment_1"), projectId: PROJECT_ID });
    seedToken(["comments:read", "comments:reply"]);

    const response = await remove();

    expect(response.status).toBe(403);
    expect(commentRows).toHaveLength(1);
  });
});
