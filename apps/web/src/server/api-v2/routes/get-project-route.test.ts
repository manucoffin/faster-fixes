import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
  seedProjects,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

async function read(id: string, query = "") {
  const response = await apiV2App.fetch(
    apiV2Request(`/projects/${id}${query}`),
  );
  return {
    status: response.status,
    body: (await response.json()) as Record<string, unknown>,
  };
}

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["projects:read"]);
  seedProjects([
    projectRow(PROJECT_ID, {
      createdAt: "2026-09-14T08:00:00.000Z",
      updatedAt: "2026-11-02T16:45:10.000Z",
    }),
    projectRow(OTHER_PROJECT_ID, { widgetEnabled: null }),
    projectRow("project_of_another_org"),
  ]);
});

describe("GET /api/v2/projects/{id}", () => {
  it("answers the Project with its settings and both ids, and no legacy key", async () => {
    const { status, body } = await read(PROJECT_ID);

    expect(status).toBe(200);
    expect(body).toEqual({
      id: PROJECT_ID,
      public_id: `proj_public_${PROJECT_ID}`,
      name: `Project ${PROJECT_ID}`,
      domain: `https://${PROJECT_ID}.example.com`,
      extra_origins: [],
      open_origins: [],
      widget_enabled: true,
      shared_review: true,
      notify_reviewer_on_reply: true,
      notify_reviewer_on_resolved: false,
      created_at: "2026-09-14T08:00:00.000Z",
      updated_at: "2026-11-02T16:45:10.000Z",
    });
  });

  it("reads widget_enabled: true on a Project with no stored Widget setting", async () => {
    expect((await read(OTHER_PROJECT_ID)).body.widget_enabled).toBe(true);
  });

  it("answers 404 to a public ID sent as the id", async () => {
    expect(await read(`proj_public_${PROJECT_ID}`)).toMatchObject({
      status: 404,
      body: { code: "not_found" },
    });
  });

  it("answers 404 to a Project of another Organization", async () => {
    expect((await read("project_of_another_org")).status).toBe(404);
  });

  it("answers 404 to a Project outside a restricted token's list", async () => {
    seedApiToken({
      ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
      scopes: ["projects:read"],
    });

    expect((await read(OTHER_PROJECT_ID)).status).toBe(404);
    expect((await read(PROJECT_ID)).status).toBe(200);
  });

  it("answers 400 naming an unknown query parameter", async () => {
    expect(await read(PROJECT_ID, "?expand=reviewers")).toMatchObject({
      status: 400,
      body: { code: "validation_failed" },
    });
  });

  it("answers 403 insufficient_scope to a token without projects:read", async () => {
    seedApiTokenScopes(["projects:write"]);

    expect(await read(PROJECT_ID)).toMatchObject({
      status: 403,
      body: { code: "insufficient_scope" },
    });
    expect(apiV2Prisma.project.findUnique).not.toHaveBeenCalled();
  });
});
