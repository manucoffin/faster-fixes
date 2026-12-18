import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Request,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  reviewerRow,
  seedApiToken,
  seedApiTokenScopes,
  seedReviewers,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

async function read(id: string, query = "") {
  const response = await apiV2App.fetch(
    apiV2Request(`/reviewers/${id}${query}`),
  );
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
}

let member: ReturnType<typeof reviewerRow>;

beforeEach(() => {
  resetApiV2Doubles();
  // After the reset, which stubs the secret the link is encrypted under.
  member = reviewerRow("reviewer_member", {
    email: "dana@client.com",
    createdAt: "2026-10-20T09:00:00.000Z",
    updatedAt: "2026-11-02T16:45:10.000Z",
  });
  seedApiTokenScopes(["reviewers:read"]);
  seedReviewers([
    member,
    reviewerRow("reviewer_import", { createdVia: "import" }),
    reviewerRow("reviewer_open_origin", {
      createdVia: "open_origin",
      withEncryptedToken: false,
    }),
    reviewerRow("reviewer_other_project", { projectId: OTHER_PROJECT_ID }),
    reviewerRow("reviewer_other_org", {
      projectId: "project_of_another_org",
    }),
  ]);
});

describe("GET /api/v2/reviewers/{id}", () => {
  it("answers the Reviewer, without link for a read-only token", async () => {
    const { status, body } = await read("reviewer_member");

    expect(status).toBe(200);
    expect(body).toEqual({
      id: "reviewer_member",
      project: { id: PROJECT_ID, name: `Project ${PROJECT_ID}` },
      name: "Reviewer reviewer_member",
      email: "dana@client.com",
      active: true,
      receives_emails: true,
      created_via: "member",
      video: null,
      link: null,
      invited_at: null,
      created_at: "2026-10-20T09:00:00.000Z",
      updated_at: "2026-11-02T16:45:10.000Z",
    });
  });

  it("answers the link to a token that also holds reviewers:write", async () => {
    seedApiTokenScopes(["reviewers:read", "reviewers:write"]);

    const { body } = await read("reviewer_member");

    expect(body.link).toBe(
      `https://${PROJECT_ID}.example.com?ff_token=${member.rawToken}`,
    );
  });

  it("resolves the import Reviewer a Feedback names, with no link", async () => {
    seedApiTokenScopes(["reviewers:read", "reviewers:write"]);

    const { status, body } = await read("reviewer_import");

    expect(status).toBe(200);
    expect(body).toMatchObject({ created_via: "import", link: null });
  });

  it("answers no link for a Reviewer born on an Open origin, whose browser holds the token", async () => {
    seedApiTokenScopes(["reviewers:read", "reviewers:write"]);

    const { status, body } = await read("reviewer_open_origin");

    expect(status).toBe(200);
    expect(body).toMatchObject({ created_via: "open_origin", link: null });
  });

  it("needs reviewers:read, which reviewers:write alone does not give", async () => {
    seedApiTokenScopes(["reviewers:write"]);

    const { status, body } = await read("reviewer_member");

    expect(status).toBe(403);
    expect(body.code).toBe("insufficient_scope");
  });

  it("answers 404 outside the token's Project coverage and in another Organization", async () => {
    seedApiToken({
      ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["reviewers:read"],
    });

    expect((await read("reviewer_other_project")).status).toBe(404);
    expect((await read("reviewer_other_org")).status).toBe(404);
    expect((await read("reviewer_unknown")).status).toBe(404);
    expect((await read("reviewer_member")).status).toBe(200);
  });

  it("refuses an unknown query parameter", async () => {
    const { status } = await read("reviewer_member", "?expand=project");

    expect(status).toBe(400);
  });
});
