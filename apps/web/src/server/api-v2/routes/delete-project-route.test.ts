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
  seedProjects,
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

type StoredProject = ReturnType<typeof projectRow>;

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  const row = apiTokenRow(undefined, { chosenProjectIds });
  seedApiToken({ ...row, scopes });
  return row;
}

/**
 * Stores `rows` and deletes from them as the database would. The token's
 * Organization reads the same table, so a deleted Project leaves its coverage.
 */
function seedProjectTable(
  rows: StoredProject[],
  token: ReturnType<typeof apiTokenRow>,
) {
  seedProjects(rows);
  apiV2Prisma.project.delete.mockImplementation(
    async ({ where }: { where: { id: string } }) => {
      const index = rows.findIndex((row) => row.id === where.id);
      if (index === -1) throw new Error("Record to delete does not exist.");
      const [row] = rows.splice(index, 1);
      token.organization.projects = token.organization.projects.filter(
        (project) => project.id !== where.id,
      );
      token.projects = token.projects.filter(
        (chosen) => chosen.projectId !== where.id,
      );
      return row;
    },
  );
}

function remove(id: string) {
  return apiV2App.request(
    apiV2Request(`/projects/${id}`, { method: "DELETE" }),
  );
}

function list() {
  return apiV2App.request(apiV2Request("/projects"));
}

let rows: StoredProject[];

function setUp(scopes: string[], chosenProjectIds?: string[]) {
  const token = seedToken(scopes, chosenProjectIds);
  rows = [projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)];
  seedProjectTable(rows, token);
}

beforeEach(() => {
  resetApiV2Doubles();
  setUp(["projects:write", "projects:read"]);
});

describe("DELETE /api/v2/projects/{id}", () => {
  it("deletes the Project and answers 204 with no body", async () => {
    const response = await remove(PROJECT_ID);

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(rows.map((row) => row.id)).toEqual([OTHER_PROJECT_ID]);
  });

  it("answers 404 to a second call", async () => {
    await remove(PROJECT_ID);
    const response = await remove(PROJECT_ID);

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ status: 404 });
  });

  it("frees the screenshots, Recordings, audio and Video files of the Project", async () => {
    apiV2Prisma.feedback.findMany.mockResolvedValue([
      {
        screenshotId: "asset_shot",
        recordingId: "asset_events",
        audioSegments: [{ assetId: "asset_audio" }],
        joinedAudioId: "asset_joined",
      },
    ]);
    apiV2Prisma.video.findMany.mockResolvedValue([
      { fileAssetId: "asset_file", posterAssetId: "asset_poster" },
    ]);
    apiV2Prisma.asset.findMany.mockImplementation(
      async ({ where }: { where: { id: { in: string[] } } }) =>
        where.id.in.map((id) => ({ id, key: `key/${id}` })),
    );

    const response = await remove(PROJECT_ID);

    expect(response.status).toBe(204);
    expect(deleteStorageObjects).toHaveBeenCalledWith([
      "key/asset_shot",
      "key/asset_events",
      "key/asset_audio",
      "key/asset_joined",
      "key/asset_file",
      "key/asset_poster",
    ]);
  });

  it("stops the Webhook deliveries about the Project and publishes no Webhook event", async () => {
    // The double holds no way to store a Webhook event, so publishing one
    // would fail the request.
    const response = await remove(PROJECT_ID);

    expect(response.status).toBe(204);
    expect(apiV2Prisma.webhookDelivery.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ stopReason: "payload_deleted" }),
      }),
    );
    expect(apiV2Prisma.webhookEventSnapshot.deleteMany).toHaveBeenCalled();
  });

  it("lets a restricted token delete the last Project of its list, after which it reaches nothing", async () => {
    resetApiV2Doubles();
    setUp(["projects:write", "projects:read"], [PROJECT_ID]);

    const response = await remove(PROJECT_ID);
    expect(response.status).toBe(204);

    // The chosen list is empty now and never widens to every Project.
    const after = await list();
    expect(after.status).toBe(200);
    expect(await after.json()).toEqual({ data: [], next_cursor: null });
    expect((await remove(OTHER_PROJECT_ID)).status).toBe(404);
    expect(rows.map((row) => row.id)).toEqual([OTHER_PROJECT_ID]);
  });

  it("answers 404 for a Project outside the token's coverage, and deletes nothing", async () => {
    resetApiV2Doubles();
    setUp(["projects:write"], [OTHER_PROJECT_ID]);

    const response = await remove(PROJECT_ID);

    expect(response.status).toBe(404);
    expect(apiV2Prisma.project.delete).not.toHaveBeenCalled();
    expect(apiV2Prisma.webhookDelivery.updateMany).not.toHaveBeenCalled();
  });

  it("answers 404 for a Project of another Organization", async () => {
    const response = await remove("project_of_another_organization");

    expect(response.status).toBe(404);
    expect(apiV2Prisma.project.delete).not.toHaveBeenCalled();
  });

  it("refuses a token without projects:write with 403 insufficient_scope", async () => {
    resetApiV2Doubles();
    setUp(["projects:read"]);

    const response = await remove(PROJECT_ID);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "insufficient_scope",
    });
    expect(apiV2Prisma.project.delete).not.toHaveBeenCalled();
  });
});
