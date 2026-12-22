import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedApiTokenScopes,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const VIDEO_ID = "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f";

type VideoRow = {
  id: string;
  projectId: string;
  state: string;
  project: { id: string; name: string };
};

const readyVideo: VideoRow = {
  id: VIDEO_ID,
  projectId: PROJECT_ID,
  state: "ready",
  project: { id: PROJECT_ID, name: "Marketing site" },
};

/**
 * Stands in for Postgres: answers the row only when the service's `where`
 * (id, covered Projects, `ready`) lets it through.
 */
function seedVideo(row: VideoRow) {
  apiV2Prisma.video.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { id: string; projectId: { in: string[] }; state: string };
    }) =>
      where.id === row.id &&
      where.projectId.in.includes(row.projectId) &&
      where.state === row.state
        ? {
            ...row,
            title: "Launch teaser, cut 3",
            filename: "teaser-cut-3.mp4",
            durationMs: null,
            width: null,
            height: null,
            annotationsOpen: false,
            _count: { feedback: 0 },
            createdAt: new Date("2026-11-03T14:20:00.000Z"),
            updatedAt: new Date("2026-11-04T09:12:33.000Z"),
          }
        : null,
  );
}

async function read(id = VIDEO_ID, query = "") {
  const response = await apiV2App.fetch(apiV2Request(`/videos/${id}${query}`));
  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  resetApiV2Doubles();
  seedVideo(readyVideo);
});

describe("GET /api/v2/videos/{id}", () => {
  it("answers the Video in snake_case with its Project", async () => {
    expect(await read()).toEqual({
      status: 200,
      body: {
        id: VIDEO_ID,
        title: "Launch teaser, cut 3",
        filename: "teaser-cut-3.mp4",
        duration_ms: null,
        width: null,
        height: null,
        annotations_open: false,
        open_feedback_count: 0,
        project: { id: PROJECT_ID, name: "Marketing site" },
        created_at: "2026-11-03T14:20:00.000Z",
        updated_at: "2026-11-04T09:12:33.000Z",
      },
    });
  });

  it("answers 404 to an unknown id and to a Video still uploading", async () => {
    expect((await read("unknown")).body).toMatchObject({
      status: 404,
      code: "not_found",
    });

    seedVideo({ ...readyVideo, state: "uploading" });
    expect((await read()).status).toBe(404);
  });

  it("answers 404, never 403, to a Video outside the token's coverage", async () => {
    seedVideo({
      ...readyVideo,
      projectId: OTHER_PROJECT_ID,
      project: { id: OTHER_PROJECT_ID, name: "Shop" },
    });
    seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));

    expect((await read()).status).toBe(404);
  });

  it("answers 404 to a Video of another Organization", async () => {
    seedVideo({ ...readyVideo, projectId: "project_of_another_org" });

    expect((await read()).status).toBe(404);
  });

  it("answers 400 to an unknown query parameter", async () => {
    expect((await read(VIDEO_ID, "?format=markdown")).status).toBe(400);
  });

  it("answers 403 insufficient_scope to a token without feedbacks:read", async () => {
    seedApiTokenScopes(["feedbacks:write"]);

    expect((await read()).body).toMatchObject({
      status: 403,
      code: "insufficient_scope",
    });
    expect(apiV2Prisma.video.findFirst).not.toHaveBeenCalled();
  });
});
