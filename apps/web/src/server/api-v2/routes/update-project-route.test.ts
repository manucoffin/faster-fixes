import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  seedApiToken,
  seedProjects,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const UPDATED_AT = "2026-12-15T10:00:00.000Z";

type StoredProject = ReturnType<typeof projectRow>;

type UpdateData = Partial<
  Pick<
    StoredProject,
    | "name"
    | "domain"
    | "sharedReview"
    | "notifyReviewerOnReply"
    | "notifyReviewerOnResolved"
  >
> & {
  widgetConfig?: { upsert: { update: { enabled: boolean } } };
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

/** Stores `rows` and applies an update to them as the database would. */
function seedProjectTable(rows: StoredProject[]) {
  seedProjects(rows);
  apiV2Prisma.project.update.mockImplementation(
    async ({ where, data }: { where: { id: string }; data: UpdateData }) => {
      const row = rows.find((candidate) => candidate.id === where.id);
      if (!row) throw new Error("Record to update not found.");
      const { widgetConfig, ...fields } = data;
      for (const [key, value] of Object.entries(
        fields as Record<string, unknown>,
      )) {
        if (value !== undefined) Object.assign(row, { [key]: value });
      }
      if (widgetConfig) row.widgetConfig = { ...widgetConfig.upsert.update };
      row.updatedAt = new Date(UPDATED_AT);
      return row;
    },
  );
}

function patch(
  id: string,
  body: unknown,
  contentType = "application/merge-patch+json",
) {
  return apiV2App.request(
    apiV2Request(`/projects/${id}`, { method: "PATCH", body, contentType }),
  );
}

type ResponseBody = Record<string, unknown> & {
  code: string;
  errors?: { pointer: string; code: string }[];
};

beforeEach(() => {
  resetApiV2Doubles();
  seedProjectTable([projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)]);
  seedToken(["projects:write"]);
});

describe("PATCH /api/v2/projects/{id}", () => {
  it("changes only the field it is sent and answers 200 with the whole Project", async () => {
    const response = await patch(PROJECT_ID, { name: "Shop" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: PROJECT_ID,
      public_id: `proj_public_${PROJECT_ID}`,
      name: "Shop",
      domain: `https://${PROJECT_ID}.example.com`,
      widget_enabled: true,
      shared_review: true,
      notify_reviewer_on_reply: true,
      notify_reviewer_on_resolved: false,
      created_at: "2026-09-14T08:00:00.000Z",
      updated_at: UPDATED_AT,
    });
  });

  it("changes every writable field at once, as application/json too", async () => {
    const response = await patch(
      PROJECT_ID,
      {
        name: "Shop",
        domain: "https://www.Shop.acme.com/cart",
        widget_enabled: false,
        shared_review: false,
        notify_reviewer_on_reply: false,
        notify_reviewer_on_resolved: true,
      },
      "application/json",
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      name: "Shop",
      domain: "shop.acme.com",
      widget_enabled: false,
      shared_review: false,
      notify_reviewer_on_reply: false,
      notify_reviewer_on_resolved: true,
    });
  });

  it("turns the Widget off on a Project with no stored Widget setting", async () => {
    seedProjectTable([projectRow(PROJECT_ID, { widgetEnabled: null })]);

    const response = await patch(PROJECT_ID, { widget_enabled: false });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ widget_enabled: false });
  });

  it("answers 200 and changes nothing on an empty patch", async () => {
    const response = await patch(PROJECT_ID, {});

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      name: `Project ${PROJECT_ID}`,
      updated_at: "2026-09-14T08:00:00.000Z",
    });
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it.each([
    ["`null` on name", { name: null }, "#/name"],
    ["`null` on domain", { domain: null }, "#/domain"],
    ["`null` on widget_enabled", { widget_enabled: null }, "#/widget_enabled"],
    ["`null` on shared_review", { shared_review: null }, "#/shared_review"],
    [
      "`null` on notify_reviewer_on_reply",
      { notify_reviewer_on_reply: null },
      "#/notify_reviewer_on_reply",
    ],
    [
      "`null` on notify_reviewer_on_resolved",
      { notify_reviewer_on_resolved: null },
      "#/notify_reviewer_on_resolved",
    ],
    ["a blank name", { name: "  " }, "#/name"],
    ["an invalid domain", { domain: "not a domain" }, "#/domain"],
    ["the read-only public_id", { public_id: "proj_mine" }, "#/public_id"],
    ["the read-only id", { id: "project_9" }, "#/id"],
    ["an unknown field", { color: "red" }, "#/color"],
  ])("answers 400 on its field for %s", async (_case, body, pointer) => {
    const response = await patch(PROJECT_ID, body);

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.code).toBe("validation_failed");
    expect(problem.errors?.map((error) => error.pointer)).toContain(pointer);
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("lets a token restricted to some Projects update one it covers", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    const response = await patch(PROJECT_ID, { name: "Shop" });

    expect(response.status).toBe(200);
  });

  it("answers 404 for a Project outside the token's coverage", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    const response = await patch(OTHER_PROJECT_ID, { name: "Shop" });

    expect(response.status).toBe(404);
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("answers 404 for a Project of another Organization", async () => {
    seedProjectTable([
      { ...projectRow("project_foreign"), organizationId: "organization_2" },
    ]);

    const response = await patch("project_foreign", { name: "Shop" });

    expect(response.status).toBe(404);
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("answers 403 insufficient_scope with projects:read alone", async () => {
    seedToken(["projects:read"]);

    const response = await patch(PROJECT_ID, { name: "Shop" });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "insufficient_scope",
    );
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });
});
