import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiV2Prisma,
  apiV2Request,
  attachmentRows,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiTokenScopes,
  storeAttachmentOf,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

// The storage double: records the keys freed.
const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const { apiV2App } = await import("../app");

const ATTACHMENT_ID = "attachment_1";
const FILE_KEY = `attachments/${ORGANIZATION_ID}/${ATTACHMENT_ID}/file`;

async function remove(id = ATTACHMENT_ID) {
  const response = await apiV2App.request(
    apiV2Request(`/attachments/${id}`, { method: "DELETE" }),
  );
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as Record<string, unknown>) : null,
  };
}

beforeEach(() => {
  resetApiV2Doubles();
  deleteStorageObjects.mockClear();
  apiV2Prisma.agentToken.findUnique.mockResolvedValue({ name: "Release bot" });
  seedApiTokenScopes(["comments:write", "feedbacks:write"]);
});

describe("DELETE /api/v2/attachments/{id}", () => {
  it("deletes an Attachment of a Comment, frees its file, then answers 404", async () => {
    storeAttachmentOf({ kind: "comment", projectId: PROJECT_ID });

    expect(await remove()).toEqual({ status: 204, body: null });
    expect(attachmentRows).toEqual([]);
    expect(deleteStorageObjects).toHaveBeenCalledWith([FILE_KEY]);
    expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        feedbackId: "feedback_1",
        type: "feedback.attachment_removed",
        data: { filename: "brief.pdf", parent: "comment" },
        actorKind: "api",
        actorTokenId: API_TOKEN_ID,
      }) as unknown,
    });

    expect((await remove()).status).toBe(404);
  });

  it("deletes an Attachment of a Feedback with `feedbacks:write`", async () => {
    seedApiTokenScopes(["feedbacks:write"]);
    storeAttachmentOf({ kind: "feedback", projectId: PROJECT_ID });

    expect((await remove()).status).toBe(204);
    expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        data: { filename: "brief.pdf", parent: "feedback" },
      }) as unknown,
    });
  });

  it("deletes an unattached Attachment for the token that uploaded it, recording nothing", async () => {
    seedApiTokenScopes(["comments:write"]);
    storeAttachmentOf({ kind: "none" }, { uploaderTokenId: API_TOKEN_ID });

    expect((await remove()).status).toBe(204);
    expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    expect(deleteStorageObjects).toHaveBeenCalledWith([FILE_KEY]);
  });

  it.each<
    [string, string[], Parameters<typeof storeAttachmentOf>[0], string[]?]
  >([
    [
      "an Attachment of a Comment to a token without `comments:write`",
      ["feedbacks:write"],
      { kind: "comment", projectId: PROJECT_ID },
      undefined,
    ],
    [
      "an Attachment of a Feedback to a token without `feedbacks:write`",
      ["comments:write"],
      { kind: "feedback", projectId: PROJECT_ID },
      undefined,
    ],
    [
      "an Attachment of a Project the token does not cover",
      ["comments:write", "feedbacks:write"],
      { kind: "comment", projectId: OTHER_PROJECT_ID },
      [PROJECT_ID],
    ],
    [
      "an unattached Attachment another token uploaded",
      ["comments:write", "feedbacks:write"],
      { kind: "none" },
      undefined,
    ],
  ])("answers 404 for %s", async (_case, scopes, parent, projects) => {
    seedApiTokenScopes(scopes, projects);
    storeAttachmentOf(parent);

    expect((await remove()).status).toBe(404);
    expect(attachmentRows).toHaveLength(1);
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("answers 409 `comment_would_be_empty` for the last Attachment of a Comment with no body", async () => {
    storeAttachmentOf({ kind: "comment", projectId: PROJECT_ID, body: "" });

    const { status, body } = await remove();

    expect(status).toBe(409);
    expect(body?.code).toBe("comment_would_be_empty");
    expect(attachmentRows).toHaveLength(1);
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("deletes one of two Attachments of a Comment with no body", async () => {
    storeAttachmentOf({ kind: "comment", projectId: PROJECT_ID, body: "" });
    storeAttachmentOf(
      { kind: "comment", projectId: PROJECT_ID, body: "" },
      {},
      "attachment_2",
    );

    expect((await remove()).status).toBe(204);
    expect(attachmentRows.map((row) => row.id)).toEqual(["attachment_2"]);
  });

  it("refuses a token holding only the legacy `feedbacks:create`", async () => {
    seedApiTokenScopes(["feedbacks:create"]);
    storeAttachmentOf({ kind: "none" }, { uploaderTokenId: API_TOKEN_ID });

    const { status, body } = await remove();

    expect(status).toBe(403);
    expect(body?.code).toBe("insufficient_scope");
  });
});
