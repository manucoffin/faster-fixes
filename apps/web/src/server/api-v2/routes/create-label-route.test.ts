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

function post(body: unknown, headers?: Record<string, string>) {
  return apiV2App.request(
    apiV2Request("/labels", { method: "POST", body, headers }),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  fakeLabelTable([labelRow("Bug", { color: "red" })]);
});

describe("POST /api/v2/labels", () => {
  it("creates the Label and answers 201 with a Location", async () => {
    const response = await post({ name: "  Needs   copy ", color: "teal" });

    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe("/api/v2/labels/label_new_1");
    expect(await response.json()).toEqual({
      id: "label_new_1",
      name: "Needs copy",
      color: "teal",
      created_at: "2026-12-16T10:00:00.000Z",
      updated_at: "2026-12-16T10:00:00.000Z",
    });
    expect(labelRows.at(-1)).toMatchObject({
      organizationId: "organization_1",
      normalizedName: "needs copy",
    });
  });

  it("gives the colour the Organization uses least when none is sent", async () => {
    const response = await post({ name: "Copy" });

    expect(((await response.json()) as { color: string }).color).toBe("orange");
  });

  it("answers 409 label_name_taken with the Label, whatever the case", async () => {
    const response = await post({ name: "BUG" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "label_name_taken",
      label: { id: "label_bug", name: "Bug" },
    });
    expect(labelRows).toHaveLength(1);
  });

  it("answers 403 limit_reached with the figures past 100 Labels", async () => {
    fakeLabelTable(
      Array.from({ length: 100 }, (_, index) => labelRow(`L${index}`)),
    );

    const response = await post({ name: "One more" });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "limit_reached",
      resource: "labels",
      limit: 100,
      current: 100,
    });
    expect(apiV2Prisma.label.create).not.toHaveBeenCalled();
  });

  it("refuses a token restricted to some Projects", async () => {
    seedToken(["feedbacks:write"], [PROJECT_ID]);

    const response = await post({ name: "Copy" });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "full_project_coverage_required",
    );
    expect(apiV2Prisma.label.create).not.toHaveBeenCalled();
  });

  it.each([
    ["a null name", { name: null }, "#/name"],
    ["a null colour", { name: "Copy", color: null }, "#/color"],
    ["an unknown colour", { name: "Copy", color: "#ff0000" }, "#/color"],
    ["a blank name", { name: "   " }, "#/name"],
    ["a name of 51 characters", { name: "x".repeat(51) }, "#/name"],
    ["no name", { color: "red" }, "#/name"],
  ])("answers 400 on the field for %s", async (_, body, pointer) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.errors?.map((error) => error.pointer)).toContain(pointer);
    expect(apiV2Prisma.label.create).not.toHaveBeenCalled();
  });

  it("answers 403 insufficient_scope with feedbacks:read only", async () => {
    seedToken(["feedbacks:read"]);

    const response = await post({ name: "Copy" });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "insufficient_scope",
    );
  });

  it("replays the first answer for the same Idempotency-Key and creates once", async () => {
    const headers = { "Idempotency-Key": "create-copy-label" };

    const first = await post({ name: "Copy" }, headers);
    const replay = await post({ name: "Copy" }, headers);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replayed")).toBe("true");
    expect(await replay.json()).toEqual(await first.json());
    expect(apiV2Prisma.label.create).toHaveBeenCalledTimes(1);
  });
});
