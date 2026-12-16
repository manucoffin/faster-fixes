import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  fakeLabelTable,
  labelRow,
  labelRows,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

type ResponseBody = Record<string, unknown> & {
  code: string;
  errors?: { pointer: string; code: string }[];
};

function list(query = "") {
  return apiV2App.request(apiV2Request(`/labels${query}`));
}

beforeEach(() => {
  resetApiV2Doubles();
  fakeLabelTable([
    labelRow("Bug", { createdAt: "2026-12-01T09:00:00.000Z" }),
    labelRow("Copy", {
      color: "blue",
      createdAt: "2026-12-02T09:00:00.000Z",
      updatedAt: "2026-12-10T09:00:00.000Z",
    }),
    labelRow("Checkout", { createdAt: "2026-12-03T09:00:00.000Z" }),
    labelRow("Elsewhere", { organizationId: "organization_2" }),
  ]);
});

describe("GET /api/v2/labels", () => {
  it("lists the Organization's Labels, newest first", async () => {
    const response = await list();

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: Record<string, unknown>[];
      next_cursor: string | null;
    };
    expect(body.data.map((label) => label.name)).toEqual([
      "Checkout",
      "Copy",
      "Bug",
    ]);
    expect(body.data[1]).toEqual({
      id: "label_copy",
      name: "Copy",
      color: "blue",
      created_at: "2026-12-02T09:00:00.000Z",
      updated_at: "2026-12-10T09:00:00.000Z",
    });
    expect(body.next_cursor).toBeNull();
  });

  it("gives the same list to a token restricted to some Projects", async () => {
    seedToken(["feedbacks:read"], [PROJECT_ID]);

    const body = (await (await list()).json()) as { data: unknown[] };

    expect(body.data).toHaveLength(3);
  });

  it("pages by updated_at without skipping or repeating a Label", async () => {
    const first = (await (await list("?sort=-updated_at&limit=2")).json()) as {
      data: { name: string }[];
      next_cursor: string;
    };
    const second = (await (
      await list(`?sort=-updated_at&limit=2&cursor=${first.next_cursor}`)
    ).json()) as { data: { name: string }[]; next_cursor: string | null };

    expect([...first.data, ...second.data].map((label) => label.name)).toEqual([
      "Copy",
      "Checkout",
      "Bug",
    ]);
    expect(second.next_cursor).toBeNull();
  });

  it("answers invalid_cursor for a cursor sent with another sort", async () => {
    const first = (await (await list("?limit=1")).json()) as {
      next_cursor: string;
    };

    const response = await list(`?sort=created_at&cursor=${first.next_cursor}`);

    expect(response.status).toBe(400);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "invalid_cursor",
    );
  });

  it("has no filter", async () => {
    const response = await list(`?name=Bug`);

    expect(response.status).toBe(400);
  });

  it("answers 403 insufficient_scope without feedbacks:read", async () => {
    seedToken(["projects:read"]);

    const response = await list();

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "insufficient_scope",
    );
    expect(apiV2Prisma.label.findMany).not.toHaveBeenCalled();
    expect(labelRows).toHaveLength(4);
  });
});
