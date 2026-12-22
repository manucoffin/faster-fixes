import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  API_TOKEN_ID,
  apiTokenRow,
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

// The storage double: a signed read names its key, its expiry and its download.
vi.mock("@/server/storage/objects", () => ({
  getStorageObjectUrl: (
    { key }: { key: string },
    expiresIn: number,
    options: { download: { filename: string; contentType: string } },
  ) =>
    Promise.resolve(
      `https://storage.test/${key}?expires=${expiresIn}&name=${options.download.filename}&type=${options.download.contentType}`,
    ),
}));

const { apiV2App } = await import("../app");

const ATTACHMENT_ID = "attachment_1";

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

type Parent =
  | { kind: "comment"; projectId: string }
  | { kind: "feedback"; projectId: string }
  | { kind: "none" };

/** A ready Attachment under `parent`, uploaded by another token unless overridden. */
function stored(parent: Parent, overrides: Record<string, unknown> = {}) {
  attachmentRows.push({
    id: ATTACHMENT_ID,
    organizationId: ORGANIZATION_ID,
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
            feedback: { projectId: parent.projectId },
          }
        : null,
    createdAt: new Date("2026-12-15T10:00:00.000Z"),
    updatedAt: new Date("2026-12-15T10:00:04.000Z"),
    uploaderKind: "api",
    uploaderTokenId: "token_2",
    uploaderUserId: null,
    uploaderReviewerId: null,
    ...overrides,
  });
}

async function read(id = ATTACHMENT_ID) {
  const response = await apiV2App.request(apiV2Request(`/attachments/${id}`));
  return { status: response.status, body: (await response.json()) as unknown };
}

beforeEach(() => {
  resetApiV2Doubles();
  seedToken(["comments:read"]);
});

describe("GET /api/v2/attachments/{id}", () => {
  it("answers an Attachment of a Comment with a fresh signed download", async () => {
    stored({ kind: "comment", projectId: PROJECT_ID });

    expect(await read()).toEqual({
      status: 200,
      body: {
        id: ATTACHMENT_ID,
        filename: "brief.pdf",
        content_type: "application/pdf",
        size: 182044,
        status: "ready",
        feedback_id: "feedback_1",
        comment_id: "comment_1",
        url: `https://storage.test/attachments/${ORGANIZATION_ID}/${ATTACHMENT_ID}/file?expires=300&name=brief.pdf&type=application/pdf`,
        url_expires_at: expect.any(String) as unknown,
        created_at: "2026-12-15T10:00:00.000Z",
        updated_at: "2026-12-15T10:00:04.000Z",
      },
    });
  });

  it("answers an Attachment of a Feedback to a token holding feedbacks:read", async () => {
    seedToken(["feedbacks:read"]);
    stored({ kind: "feedback", projectId: PROJECT_ID });

    expect(await read()).toMatchObject({
      status: 200,
      body: { feedback_id: "feedback_1", comment_id: null },
    });
  });

  it.each([
    [
      "a Comment's, to a token without comments:read",
      ["feedbacks:read", "comments:write"],
      { kind: "comment", projectId: PROJECT_ID } as const,
      undefined,
    ],
    [
      "a Feedback's, to a token without feedbacks:read",
      ["comments:read", "feedbacks:write"],
      { kind: "feedback", projectId: PROJECT_ID } as const,
      undefined,
    ],
    [
      "a Comment's, outside the Projects the token covers",
      ["comments:read"],
      { kind: "comment", projectId: OTHER_PROJECT_ID } as const,
      [PROJECT_ID],
    ],
    [
      "a Feedback's, outside the Projects the token covers",
      ["feedbacks:read"],
      { kind: "feedback", projectId: OTHER_PROJECT_ID } as const,
      [PROJECT_ID],
    ],
    [
      "an unattached one, to a token that did not upload it",
      ["comments:read", "feedbacks:read", "comments:write"],
      { kind: "none" } as const,
      undefined,
    ],
  ])("answers 404 for %s", async (_case, scopes, parent, chosenProjectIds) => {
    seedToken(scopes, chosenProjectIds);
    stored(parent);

    expect((await read()).status).toBe(404);
  });

  it("answers an unattached Attachment to the token that uploaded it", async () => {
    seedToken(["comments:write"]);
    stored({ kind: "none" }, { uploaderTokenId: API_TOKEN_ID });

    expect(await read()).toMatchObject({
      status: 200,
      body: { feedback_id: null, comment_id: null, status: "ready" },
    });
  });

  it("answers an Attachment still uploading with no URL", async () => {
    seedToken(["comments:write"]);
    stored(
      { kind: "none" },
      { uploaderTokenId: API_TOKEN_ID, state: "uploading" },
    );

    expect(await read()).toMatchObject({
      status: 200,
      body: { status: "uploading", url: null, url_expires_at: null },
    });
  });

  it("answers 404 for an unknown id and for an Attachment of another Organization", async () => {
    stored(
      { kind: "comment", projectId: PROJECT_ID },
      { organizationId: "organization_2" },
    );

    expect((await read()).status).toBe(404);
    expect((await read("attachment_missing")).status).toBe(404);
  });

  it("answers 403 to a token holding no read or write scope on Feedback or Comments", async () => {
    seedToken(["projects:read"]);
    stored({ kind: "comment", projectId: PROJECT_ID });

    expect((await read()).status).toBe(403);
  });
});
