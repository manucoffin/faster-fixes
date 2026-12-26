import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
  seedVideos,
  videoRow,
} from "../api-v2-test-doubles";
import { listCaller } from "../list-test-client";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { list, problemOf, ids, readAll } = listCaller<{
  id: string;
  project: { id: string };
}>("/videos");

beforeEach(() => {
  resetApiV2Doubles();
});

describe("GET /api/v2/videos", () => {
  it("answers { data, next_cursor } newest first, each Video in snake_case with its Project", async () => {
    seedVideos([
      videoRow("a", { createdAt: "2026-11-01T00:00:00.000Z" }),
      videoRow("b", {
        createdAt: "2026-11-03T00:00:00.000Z",
        updatedAt: "2026-11-05T00:00:00.000Z",
      }),
      videoRow("c", { createdAt: "2026-11-02T00:00:00.000Z" }),
    ]);

    const { response, body } = await list();

    expect(response.status).toBe(200);
    expect(Object.keys(body)).toEqual(["data", "next_cursor"]);
    expect(ids(body)).toEqual(["b", "c", "a"]);
    expect(body.next_cursor).toBeNull();
    expect(body.data[0]).toEqual({
      id: "b",
      title: "Video b",
      filename: "b.mp4",
      duration_ms: 92000,
      width: 1920,
      height: 1080,
      annotations_open: true,
      open_feedback_count: 2,
      project: { id: PROJECT_ID, name: "Marketing site" },
      created_at: "2026-11-03T00:00:00.000Z",
      updated_at: "2026-11-05T00:00:00.000Z",
    });
  });

  it("leaves out a Video still uploading", async () => {
    seedVideos([
      videoRow("ready"),
      videoRow("uploading", { state: "uploading" }),
    ]);

    expect(ids((await list()).body)).toEqual(["ready"]);
  });

  it("pages through Videos sharing a timestamp without skipping or repeating one", async () => {
    seedVideos(["e", "b", "d", "a", "c"].map((id) => videoRow(id)));

    expect(await readAll(2)).toEqual(["e", "d", "c", "b", "a"]);
  });

  it("sorts by updated_at ascending", async () => {
    seedVideos([
      videoRow("late", { updatedAt: "2026-11-09T00:00:00.000Z" }),
      videoRow("early", { updatedAt: "2026-11-05T00:00:00.000Z" }),
    ]);

    expect(ids((await list("?sort=updated_at")).body)).toEqual([
      "early",
      "late",
    ]);
  });

  it("coerces a limit above 100 down to 100", async () => {
    await list("?limit=500");

    expect(apiV2Prisma.video.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ take: 101 }),
    );
  });

  it("answers 400 invalid_cursor to a cursor reused with another project filter", async () => {
    seedVideos([
      videoRow("a", { createdAt: "2026-11-01T00:00:00.000Z" }),
      videoRow("b", { createdAt: "2026-11-02T00:00:00.000Z" }),
    ]);
    const { body } = await list("?limit=1");

    expect(
      await problemOf(`?project=${PROJECT_ID}&cursor=${body.next_cursor}`),
    ).toMatchObject({ status: 400, code: "invalid_cursor" });
  });

  it("answers 400 naming an unknown query parameter", async () => {
    expect(await problemOf("?status=new")).toMatchObject({
      status: 400,
      code: "validation_failed",
      errors: [
        expect.objectContaining({ pointer: "?status", code: "unknown_field" }),
      ],
    });
  });

  it("narrows to the Projects named by internal id, never by public id", async () => {
    seedVideos([
      videoRow("mine"),
      videoRow("shop", { projectId: OTHER_PROJECT_ID }),
    ]);

    expect(ids((await list(`?project=${OTHER_PROJECT_ID}`)).body)).toEqual([
      "shop",
    ]);
    expect(ids((await list("?project=proj_public_2")).body)).toEqual([]);
  });

  describe("Project coverage", () => {
    beforeEach(() => {
      seedVideos([
        videoRow("covered"),
        videoRow("uncovered", { projectId: OTHER_PROJECT_ID }),
        videoRow("another_org", { projectId: "project_of_another_org" }),
      ]);
      seedApiToken(apiTokenRow(undefined, { chosenProjectIds: [PROJECT_ID] }));
    });

    it("lists the covered Projects only", async () => {
      expect(ids((await list()).body)).toEqual(["covered"]);
    });

    it("never widens to a Project outside the coverage asked for by id", async () => {
      expect(ids((await list(`?project=${OTHER_PROJECT_ID}`)).body)).toEqual(
        [],
      );
    });
  });
});
