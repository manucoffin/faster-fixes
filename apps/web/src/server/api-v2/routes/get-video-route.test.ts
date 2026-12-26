import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  videoRow,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

const VIDEO_ID = "5b7d9f1a-3c5e-4a7b-9d1f-6a8c0e2b4d6f";

const readyVideo = {
  ...videoRow(VIDEO_ID, {
    createdAt: "2026-11-03T14:20:00.000Z",
    updatedAt: "2026-11-04T09:12:33.000Z",
  }),
  durationMs: null,
  width: null,
  height: null,
};

/**
 * Stands in for Postgres: answers the row only when the service's `where`
 * (id, covered Projects, `ready`) lets it through.
 */
function seedVideo(row: typeof readyVideo) {
  apiV2Prisma.video.findFirst.mockImplementation(
    async ({
      where,
    }: {
      where: { id: string; projectId: { in: string[] }; state: string };
    }) =>
      where.id === row.id &&
      where.projectId.in.includes(row.projectId) &&
      where.state === row.state
        ? row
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
        title: `Video ${VIDEO_ID}`,
        filename: `${VIDEO_ID}.mp4`,
        duration_ms: null,
        width: null,
        height: null,
        annotations_open: true,
        open_feedback_count: 2,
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
});
