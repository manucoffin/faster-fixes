import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  attachmentRows,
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

// The storage double: records the keys freed.
const { deleteStorageObjects } = vi.hoisted(() => ({
  deleteStorageObjects: vi.fn(async () => ({ errors: [] })),
}));
vi.mock("@/server/storage/objects", () => ({ deleteStorageObjects }));

const { apiV2App } = await import("../app");

const ATTACHMENT_ID = "attachment_1";
const FILE_KEY = `attachments/${ORGANIZATION_ID}/${ATTACHMENT_ID}/file`;

function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

type Parent =
  | { kind: "comment"; projectId: string; body?: string }
  | { kind: "feedback"; projectId: string }
  | { kind: "none" };

/** A ready Attachment under `parent`, uploaded by another token unless overridden. */
function stored(
  parent: Parent,
  overrides: Record<string, unknown> = {},
  id = ATTACHMENT_ID,
) {
  attachmentRows.push({
    id,
    organizationId: ORGANIZATION_ID,
    assetId: `asset_${id}`,
    filename: "brief.pdf",
    contentType: "application/pdf",
    size: 182044,
    state: "ready",
    feedbackId: parent.kind === "feedback" ? "feedback_1" : null,
    commentId: parent.kind === "comment" ? "comment_1" : null,
    feedback:
      parent.kind === "feedback" ? { projectId: parent.projectId } : null,
    comment:
      parent.kind === "comment"
        ? {
            feedbackId: "feedback_1",
            body: parent.body ?? "See the log.",
            feedback: { projectId: parent.projectId },
          }
        : null,
    uploaderKind: "api",
    uploaderTokenId: "token_2",
    uploaderUserId: null,
    uploaderReviewerId: null,
    ...overrides,
  });
}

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
  seedToken(["comments:write", "feedbacks:write"]);
});

describe("DELETE /api/v2/attachments/{id}", () => {
  it("deletes an Attachment of a Comment, frees its file, then answers 404", async () => {
    stored({ kind: "comment", projectId: PROJECT_ID });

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
    seedToken(["feedbacks:write"]);
    stored({ kind: "feedback", projectId: PROJECT_ID });

    expect((await remove()).status).toBe(204);
    expect(apiV2Prisma.activityEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        data: { filename: "brief.pdf", parent: "feedback" },
      }) as unknown,
    });
  });

  it("deletes an unattached Attachment for the token that uploaded it, recording nothing", async () => {
    seedToken(["comments:write"]);
    stored({ kind: "none" }, { uploaderTokenId: API_TOKEN_ID });

    expect((await remove()).status).toBe(204);
    expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    expect(deleteStorageObjects).toHaveBeenCalledWith([FILE_KEY]);
  });

  it.each<[string, string[], Parent, string[] | undefined]>([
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
    seedToken(scopes, projects);
    stored(parent);

    expect((await remove()).status).toBe(404);
    expect(attachmentRows).toHaveLength(1);
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("answers 409 `comment_would_be_empty` for the last Attachment of a Comment with no body", async () => {
    stored({ kind: "comment", projectId: PROJECT_ID, body: "" });

    const { status, body } = await remove();

    expect(status).toBe(409);
    expect(body?.code).toBe("comment_would_be_empty");
    expect(attachmentRows).toHaveLength(1);
    expect(deleteStorageObjects).not.toHaveBeenCalled();
  });

  it("deletes one of two Attachments of a Comment with no body", async () => {
    stored({ kind: "comment", projectId: PROJECT_ID, body: "" });
    stored(
      { kind: "comment", projectId: PROJECT_ID, body: "" },
      {},
      "attachment_2",
    );

    expect((await remove()).status).toBe(204);
    expect(attachmentRows.map((row) => row.id)).toEqual(["attachment_2"]);
  });

  it("refuses a token holding only the legacy `feedbacks:create`", async () => {
    seedToken(["feedbacks:create"]);
    stored({ kind: "none" }, { uploaderTokenId: API_TOKEN_ID });

    const { status, body } = await remove();

    expect(status).toBe(403);
    expect(body?.code).toBe("insufficient_scope");
  });
});
