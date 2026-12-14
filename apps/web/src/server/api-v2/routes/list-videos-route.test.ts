import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeKeysetFindMany,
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

type VideoRowOverrides = {
  projectId?: string;
  state?: string;
  createdAt?: string;
  /** Omitted → the creation instant. */
  updatedAt?: string;
};

function videoRow(
  id: string,
  {
    projectId = PROJECT_ID,
    state = "ready",
    createdAt = "2026-11-04T09:00:00.000Z",
    updatedAt,
  }: VideoRowOverrides = {},
) {
  return {
    id,
    projectId,
    state,
    project: {
      id: projectId,
      name: projectId === PROJECT_ID ? "Marketing site" : "Shop",
    },
    title: `Video ${id}`,
    filename: `${id}.mp4`,
    durationMs: 92000,
    width: 1920,
    height: 1080,
    annotationsOpen: true,
    _count: { feedback: 2 },
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt ?? createdAt),
  };
}

function seedVideos(rows: ReturnType<typeof videoRow>[]) {
  apiV2Prisma.video.findMany.mockImplementation(fakeKeysetFindMany(rows));
}

type ListBody = {
  data: { id: string; project: { id: string } }[];
  next_cursor: string | null;
};

async function list(query = "") {
  const response = await apiV2App.fetch(apiV2Request(`/videos${query}`));
  return { response, body: (await response.json()) as ListBody };
}

async function problemOf(query: string) {
  const response = await apiV2App.fetch(apiV2Request(`/videos${query}`));
  const body = (await response.json()) as {
    code: string;
    errors?: { pointer: string; code: string }[];
  };
  return { status: response.status, ...body };
}

const ids = (body: ListBody) => body.data.map(({ id }) => id);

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

    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const { body }: { body: ListBody } = await list(
        `?limit=2${cursor ? `&cursor=${cursor}` : ""}`,
      );
      seen.push(...ids(body));
      cursor = body.next_cursor;
    } while (cursor);

    expect(seen).toEqual(["e", "d", "c", "b", "a"]);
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

  it("answers 403 insufficient_scope to a token without feedbacks:read", async () => {
    seedApiTokenScopes(["feedbacks:write"]);

    expect(await problemOf("")).toMatchObject({
      status: 403,
      code: "insufficient_scope",
    });
    expect(apiV2Prisma.video.findMany).not.toHaveBeenCalled();
  });
});
