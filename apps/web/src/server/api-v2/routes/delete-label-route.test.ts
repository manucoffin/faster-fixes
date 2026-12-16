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

function remove(id: string) {
  return apiV2App.request(apiV2Request(`/labels/${id}`, { method: "DELETE" }));
}

beforeEach(() => {
  resetApiV2Doubles();
  fakeLabelTable([
    labelRow("Bug"),
    labelRow("Elsewhere", { organizationId: "organization_2" }),
  ]);
});

describe("DELETE /api/v2/labels/{id}", () => {
  it("deletes the Label and answers 204, then 404 on a second call", async () => {
    const first = await remove("label_bug");
    const second = await remove("label_bug");

    expect(first.status).toBe(204);
    expect(await first.text()).toBe("");
    expect(labelRows.map((label) => label.id)).toEqual(["label_elsewhere"]);
    expect(second.status).toBe(404);
  });

  it("writes no Activity entry and touches no Feedback", async () => {
    await remove("label_bug");

    expect(apiV2Prisma.activityEntry.create).not.toHaveBeenCalled();
    expect(apiV2Prisma.activityEntry.createMany).not.toHaveBeenCalled();
    expect(apiV2Prisma.feedback.update).not.toHaveBeenCalled();
  });

  it("refuses a token restricted to some Projects", async () => {
    seedToken(["feedbacks:write"], [PROJECT_ID]);

    const response = await remove("label_bug");

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "full_project_coverage_required",
    );
    expect(labelRows).toHaveLength(2);
  });

  it("answers 404 for a Label of another Organization", async () => {
    const response = await remove("label_elsewhere");

    expect(response.status).toBe(404);
    expect(labelRows).toHaveLength(2);
  });

  it("answers 403 insufficient_scope with feedbacks:read only", async () => {
    seedToken(["feedbacks:read"]);

    const response = await remove("label_bug");

    expect(response.status).toBe(403);
    expect(labelRows).toHaveLength(2);
  });
});
