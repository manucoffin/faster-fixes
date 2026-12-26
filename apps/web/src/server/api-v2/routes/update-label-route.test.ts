import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiV2Prisma,
  apiV2Request,
  fakeLabelTable,
  labelRow,
  resetApiV2Doubles,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", () => import("../api-v2-prisma-test-doubles"));

const { apiV2App } = await import("../app");

type ResponseBody = Record<string, unknown> & {
  code: string;
  errors?: { pointer: string; code: string }[];
};

function patch(id: string, body: unknown) {
  return apiV2App.request(
    apiV2Request(`/labels/${id}`, {
      method: "PATCH",
      body,
      contentType: "application/merge-patch+json",
    }),
  );
}

beforeEach(() => {
  resetApiV2Doubles();
  fakeLabelTable([
    labelRow("Bug"),
    labelRow("Copy", { color: "blue" }),
    labelRow("Elsewhere", { organizationId: "organization_2" }),
  ]);
});

describe("PATCH /api/v2/labels/{id}", () => {
  it("renames and recolours the Label and answers it whole", async () => {
    const response = await patch("label_bug", {
      name: "Defect",
      color: "orange",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "label_bug",
      name: "Defect",
      color: "orange",
      created_at: "2026-12-01T09:00:00.000Z",
      updated_at: "2026-12-16T11:00:00.000Z",
    });
  });

  it("allows another case of the Label's own name", async () => {
    const response = await patch("label_bug", { name: "BUG" });

    expect(response.status).toBe(200);
    expect(((await response.json()) as { name: string }).name).toBe("BUG");
  });

  it("answers 409 label_name_taken for another Label's name in another case", async () => {
    const response = await patch("label_bug", { name: "copy" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      code: "label_name_taken",
      label: { id: "label_copy", name: "Copy" },
    });
    expect(apiV2Prisma.label.update).not.toHaveBeenCalled();
  });

  it.each([
    ["a null name", { name: null }, "#/name"],
    ["a null colour", { color: null }, "#/color"],
    ["an unknown colour", { color: "beige" }, "#/color"],
    [
      "a read-only field",
      { created_at: "2026-01-01T00:00:00.000Z" },
      "#/created_at",
    ],
  ])("answers 400 for %s", async (_, body, pointer) => {
    const response = await patch("label_bug", body);

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.errors?.map((error) => error.pointer)).toEqual([pointer]);
    expect(apiV2Prisma.label.update).not.toHaveBeenCalled();
  });

  it("answers 404 for a Label of another Organization", async () => {
    const response = await patch("label_elsewhere", { color: "teal" });

    expect(response.status).toBe(404);
    expect(apiV2Prisma.label.update).not.toHaveBeenCalled();
  });
});
