import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
  seedProjects,
} from "../api-v2-test-doubles";
import { listCaller } from "../list-test-client";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { list, problemOf, ids, readAll } = listCaller("/projects");

beforeEach(() => {
  resetApiV2Doubles();
  seedApiTokenScopes(["projects:read"]);
});

describe("GET /api/v2/projects", () => {
  it("answers { data, next_cursor } newest first, each Project in snake_case with both ids", async () => {
    seedProjects([
      projectRow(PROJECT_ID, { createdAt: "2026-09-01T00:00:00.000Z" }),
      projectRow(OTHER_PROJECT_ID, {
        createdAt: "2026-10-01T00:00:00.000Z",
        updatedAt: "2026-11-02T00:00:00.000Z",
      }),
    ]);

    const { response, body } = await list();

    expect(response.status).toBe(200);
    expect(Object.keys(body)).toEqual(["data", "next_cursor"]);
    expect(ids(body)).toEqual([OTHER_PROJECT_ID, PROJECT_ID]);
    expect(body.next_cursor).toBeNull();
    expect(body.data[0]).toEqual({
      id: OTHER_PROJECT_ID,
      public_id: `proj_public_${OTHER_PROJECT_ID}`,
      name: `Project ${OTHER_PROJECT_ID}`,
      domain: `https://${OTHER_PROJECT_ID}.example.com`,
      extra_origins: [],
      open_origins: [],
      widget_enabled: true,
      shared_review: true,
      notify_reviewer_on_reply: true,
      notify_reviewer_on_resolved: false,
      created_at: "2026-10-01T00:00:00.000Z",
      updated_at: "2026-11-02T00:00:00.000Z",
    });
  });

  it("never hands out the legacy per-Project key", async () => {
    seedProjects([projectRow(PROJECT_ID)]);

    const { body } = await list();

    expect(JSON.stringify(body)).not.toMatch(/legacy_key_hash|a1b2|api_key/);
  });

  it("reads widget_enabled from the stored Widget setting, true when there is none", async () => {
    seedProjects([
      projectRow(PROJECT_ID, {
        createdAt: "2026-09-01T00:00:00.000Z",
        widgetEnabled: false,
      }),
      projectRow(OTHER_PROJECT_ID, {
        createdAt: "2026-10-01T00:00:00.000Z",
        widgetEnabled: null,
      }),
    ]);

    const { body } = await list();

    expect(body.data.map(({ widget_enabled }) => widget_enabled)).toEqual([
      true,
      false,
    ]);
  });

  it("pages through Projects sharing a timestamp without skipping or repeating one", async () => {
    const all = [PROJECT_ID, OTHER_PROJECT_ID];
    seedProjects(all.map((id) => projectRow(id)));

    expect(await readAll(1)).toEqual([OTHER_PROJECT_ID, PROJECT_ID]);
  });

  it("sorts by updated_at ascending", async () => {
    seedProjects([
      projectRow(PROJECT_ID, { updatedAt: "2026-11-09T00:00:00.000Z" }),
      projectRow(OTHER_PROJECT_ID, { updatedAt: "2026-11-05T00:00:00.000Z" }),
    ]);

    expect(ids((await list("?sort=updated_at")).body)).toEqual([
      OTHER_PROJECT_ID,
      PROJECT_ID,
    ]);
  });

  it("answers 400 invalid_cursor to a cursor reused with another sort", async () => {
    seedProjects([
      projectRow(PROJECT_ID, { createdAt: "2026-09-01T00:00:00.000Z" }),
      projectRow(OTHER_PROJECT_ID, { createdAt: "2026-10-01T00:00:00.000Z" }),
    ]);
    const { body } = await list("?limit=1");

    expect(
      await problemOf(`?sort=updated_at&cursor=${body.next_cursor}`),
    ).toMatchObject({ status: 400, code: "invalid_cursor" });
  });

  it("answers 400 naming an unknown query parameter", async () => {
    expect(await problemOf("?domain=acme.com")).toMatchObject({
      status: 400,
      code: "validation_failed",
      errors: [
        expect.objectContaining({ pointer: "?domain", code: "unknown_field" }),
      ],
    });
  });

  describe("Project coverage", () => {
    beforeEach(() => {
      seedProjects([
        projectRow(PROJECT_ID),
        projectRow(OTHER_PROJECT_ID),
        projectRow("project_of_another_org"),
      ]);
    });

    it("lists every Project of the Organization for a token covering them all, and none of another", async () => {
      expect(ids((await list()).body).sort()).toEqual([
        PROJECT_ID,
        OTHER_PROJECT_ID,
      ]);
    });

    it("lists the Projects of a restricted token's list only", async () => {
      seedApiToken({
        ...apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }),
        scopes: ["projects:read"],
      });

      expect(ids((await list()).body)).toEqual([PROJECT_ID]);
    });
  });
});
