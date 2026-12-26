import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Prisma,
  apiV2Request,
  fakeLabelTable,
  labelRow,
  labelRows,
  resetApiV2Doubles,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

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

  it("answers 404 for a Label of another Organization", async () => {
    const response = await remove("label_elsewhere");

    expect(response.status).toBe(404);
    expect(labelRows).toHaveLength(2);
  });
});
