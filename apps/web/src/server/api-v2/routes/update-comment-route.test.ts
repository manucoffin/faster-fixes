import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  attachmentRows,
  commentRow,
  commentRows,
  fakeCommentTable,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

// The storage double: a signed read names its key; a deletion is recorded.
const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({
  deleteStorageObjects,
  getStorageObjectUrl: ({ key }: { key: string }) =>
    Promise.resolve(`https://storage.test/${key}`),
}));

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
  deleteStorageObjects.mockClear();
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

  describe("attachments", () => {
    /** A ready Attachment the calling token uploaded, unless overridden. */
    function uploaded(id: string, overrides: Record<string, unknown> = {}) {
      attachmentRows.push({
        id,
        organizationId: ORGANIZATION_ID,
        assetId: `asset_${id}`,
        filename: `${id}.pdf`,
        contentType: "application/pdf",
        size: 1200,
        state: "ready",
        feedbackId: null,
        commentId: null,
        comment: null,
        createdAt: new Date("2026-12-15T10:00:00.000Z"),
        updatedAt: new Date("2026-12-15T10:00:04.000Z"),
        uploaderKind: "api",
        uploaderTokenId: API_TOKEN_ID,
        uploaderUserId: null,
        uploaderReviewerId: null,
        ...overrides,
      });
    }

    const onComment = { commentId: "comment_1" };

    async function attachmentIdsOf(response: Response) {
      const comment = (await response.json()) as {
        attachments: { id: string }[];
      };
      return comment.attachments.map((attachment) => attachment.id);
    }

    it("keeps, attaches and deletes as the whole list says", async () => {
      seedComment(OWN_TOKEN);
      uploaded("kept", onComment);
      uploaded("dropped", onComment);
      uploaded("new");

      const response = await patch({ attachments: ["kept", "new"] });

      expect(response.status).toBe(200);
      expect(await attachmentIdsOf(response)).toEqual(["kept", "new"]);
      expect(attachmentRows.map((row) => row.id)).toEqual(["kept", "new"]);
      expect(deleteStorageObjects).toHaveBeenCalledWith([
        `attachments/${ORGANIZATION_ID}/dropped/file`,
      ]);
      expect(apiV2Prisma.activityEntry.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            feedbackId: FEEDBACK_ID,
            type: "feedback.attachment_removed",
            data: { filename: "dropped.pdf", parent: "comment" },
            actorKind: "api",
            actorTokenId: API_TOKEN_ID,
          }),
        ],
      });
      expect(commentRows[0]?.body).toBe("Comment comment_1");
    });

    it.each([
      ["`null`", null],
      ["`[]`", []],
    ])("removes them all with %s", async (_case, attachments) => {
      seedComment(OWN_TOKEN);
      uploaded("a", onComment);
      uploaded("b", onComment);

      const response = await patch({ attachments });

      expect(response.status).toBe(200);
      expect(await attachmentIdsOf(response)).toEqual([]);
      expect(attachmentRows).toEqual([]);
    });

    it("accepts an empty body while an Attachment stays", async () => {
      seedComment(OWN_TOKEN);
      uploaded("a", onComment);

      const response = await patch({ body: "" });

      expect(response.status).toBe(200);
      expect(commentRows[0]?.body).toBe("");
    });

    it("answers 400 for an edit leaving neither a body nor an Attachment", async () => {
      seedComment(OWN_TOKEN);
      uploaded("a", onComment);

      const response = await patch({ body: "", attachments: [] });

      expect(response.status).toBe(400);
      expect(attachmentRows).toHaveLength(1);
      expect(apiV2Prisma.comment.update).not.toHaveBeenCalled();
    });

    it("answers 400 for more than 5", async () => {
      seedComment(OWN_TOKEN);
      const ids = ["a", "b", "c", "d", "e", "f"];
      ids.forEach((id) => uploaded(id));

      const response = await patch({ attachments: ids });

      expect(response.status).toBe(400);
    });

    it.each([
      [
        "uploaded by another token",
        { uploaderTokenId: "token_2" },
        "attachment_not_found",
      ],
      ["still uploading", { state: "uploading" }, "attachment_not_ready"],
      [
        "attached elsewhere",
        { commentId: "comment_9" },
        "attachment_already_attached",
      ],
    ])(
      "answers 400 on the pointer of a new id %s, changing nothing",
      async (_case, overrides, code) => {
        seedComment(OWN_TOKEN);
        uploaded("kept", onComment);
        uploaded("new", overrides);

        const response = await patch({ attachments: ["kept", "new"] });

        expect(response.status).toBe(400);
        const problem = (await response.json()) as {
          errors: { pointer: string; code: string }[];
        };
        expect(problem.errors).toEqual([
          expect.objectContaining({ pointer: "#/attachments/1", code }),
        ]);
        expect(apiV2Prisma.comment.update).not.toHaveBeenCalled();
      },
    );

    it("answers 403 `not_comment_author` for another token's Comment", async () => {
      seedComment({ kind: "api", id: "token_2", name: "Other bot" });
      uploaded("a", onComment);

      const response = await patch({ attachments: [] });

      expect(response.status).toBe(403);
      expect(attachmentRows).toHaveLength(1);
    });
  });
});
