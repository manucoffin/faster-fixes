import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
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

function get(id: string) {
  return apiV2App.request(apiV2Request(`/labels/${id}`));
}

beforeEach(() => {
  resetApiV2Doubles();
  fakeLabelTable([
    labelRow("Bug"),
    labelRow("Elsewhere", { organizationId: "organization_2" }),
  ]);
});

describe("GET /api/v2/labels/{id}", () => {
  it("reads a Label of the Organization", async () => {
    const response = await get("label_bug");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "label_bug",
      name: "Bug",
      color: "red",
      created_at: "2026-12-01T09:00:00.000Z",
      updated_at: "2026-12-01T09:00:00.000Z",
    });
  });

  it("reads it for a token restricted to some Projects", async () => {
    seedToken(["feedbacks:read"], [PROJECT_ID]);

    expect((await get("label_bug")).status).toBe(200);
  });

  it("answers 404 for a Label of another Organization", async () => {
    const response = await get("label_elsewhere");

    expect(response.status).toBe(404);
    expect(((await response.json()) as ResponseBody).code).toBe("not_found");
  });

  it("answers 404 for an unknown id", async () => {
    expect((await get("label_missing")).status).toBe(404);
  });

  it("answers 403 insufficient_scope without feedbacks:read", async () => {
    seedToken(["projects:read"]);

    const response = await get("label_bug");

    expect(response.status).toBe(403);
    expect(labelRows).toHaveLength(2);
  });
});
