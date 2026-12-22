import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
    | "extraOrigins"
    | "openOrigins"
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
      extra_origins: [],
      open_origins: [],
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
    ["`null` on extra_origins", { extra_origins: null }, "#/extra_origins"],
    ["`null` on open_origins", { open_origins: null }, "#/open_origins"],
    [
      "an Open origin that is not text",
      { open_origins: [42] },
      "#/open_origins/0",
    ],
    [
      "an Extra origin that is not text",
      { extra_origins: [42] },
      "#/extra_origins/0",
    ],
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

describe("PATCH /api/v2/projects/{id} on the Extra origins", () => {
  function seedExtraOrigins(extraOrigins: string[]) {
    seedProjectTable([
      { ...projectRow(PROJECT_ID, { extraOrigins }), domain: "acme.com" },
    ]);
  }

  beforeEach(() => seedExtraOrigins([]));

  async function refusals(response: Response) {
    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.code).toBe("validation_failed");
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
    return problem.errors?.map(({ pointer, code }) => ({ pointer, code }));
  }

  it("replaces the list whole, normalised, duplicates dropped in the order written", async () => {
    seedExtraOrigins(["old-staging.com"]);

    const response = await patch(PROJECT_ID, {
      extra_origins: [
        "https://www.Staging-Agency.com/review?step=2",
        "client-preview.vercel.app",
        "staging-agency.com:8443",
      ],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      extra_origins: ["staging-agency.com", "client-preview.vercel.app"],
    });
  });

  it("accepts patterns holding one `*`, normalised", async () => {
    const response = await patch(PROJECT_ID, {
      extra_origins: [
        "https://Mysite-*.vercel.app/preview",
        "*-myteam.vercel.app",
        "*.mysite.pages.dev",
      ],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      extra_origins: [
        "mysite-*.vercel.app",
        "*-myteam.vercel.app",
        "*.mysite.pages.dev",
      ],
    });
  });

  it("empties the list on []", async () => {
    seedExtraOrigins(["staging-agency.com"]);

    const response = await patch(PROJECT_ID, { extra_origins: [] });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ extra_origins: [] });
  });

  it("leaves the list alone when the field is absent", async () => {
    seedExtraOrigins(["staging-agency.com"]);

    const response = await patch(PROJECT_ID, { name: "Shop" });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      name: "Shop",
      extra_origins: ["staging-agency.com"],
    });
  });

  it("accepts three entries once duplicates are dropped", async () => {
    const response = await patch(PROJECT_ID, {
      extra_origins: [
        "a.agency.com",
        "b.agency.com",
        "A.agency.com",
        "c.agency.com",
      ],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      extra_origins: ["a.agency.com", "b.agency.com", "c.agency.com"],
    });
  });

  it.each([
    ["not a host", "not a host", "invalid_host"],
    ["a single label", "intranet", "invalid_host"],
    ["localhost", "localhost:3000", "invalid_host"],
    ["an IP address", "http://192.168.1.10", "invalid_host"],
    ["two `*`", "*-*.mysite.pages.dev", "invalid_host"],
    ["`*` under a private suffix", "*.vercel.app", "wildcard_too_broad"],
    ["`*` under a public suffix", "*.com", "wildcard_too_broad"],
    ["`*` in the public suffix", "mysite.*", "wildcard_too_broad"],
    ["a pattern inside the domain", "*.acme.com", "covered_by_domain"],
    ["the domain itself", "https://www.acme.com", "covered_by_domain"],
    ["a subdomain of the domain", "staging.acme.com", "covered_by_domain"],
  ])("refuses %s on its entry", async (_case, entry, code) => {
    const response = await patch(PROJECT_ID, {
      extra_origins: ["staging-agency.com", entry],
    });

    expect(await refusals(response)).toEqual([
      { pointer: "#/extra_origins/1", code },
    ]);
  });

  it("refuses the first entry past three as too_big", async () => {
    const response = await patch(PROJECT_ID, {
      extra_origins: [
        "a.agency.com",
        "b.agency.com",
        "c.agency.com",
        "d.agency.com",
        "e.agency.com",
      ],
    });

    expect(await refusals(response)).toEqual([
      { pointer: "#/extra_origins/3", code: "too_big" },
    ]);
  });

  it("points at every faulty entry in one answer, each detail naming its entry", async () => {
    const response = await patch(PROJECT_ID, {
      extra_origins: ["bad host", "staging-agency.com", "app.acme.com"],
    });

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody & {
      errors: { pointer: string; code: string; detail: string }[];
    };
    expect(problem.errors).toEqual([
      {
        pointer: "#/extra_origins/0",
        code: "invalid_host",
        detail: expect.stringContaining("`bad host`"),
      },
      {
        pointer: "#/extra_origins/2",
        code: "covered_by_domain",
        detail: expect.stringContaining("`app.acme.com`"),
      },
    ]);
  });

  it("refuses a domain that covers a stored entry, on that entry's stored index", async () => {
    seedExtraOrigins(["staging-agency.com", "client.agency.com"]);

    const response = await patch(PROJECT_ID, { domain: "agency.com" });

    expect(await refusals(response)).toEqual([
      { pointer: "#/extra_origins/1", code: "covered_by_domain" },
    ]);
  });

  it("accepts a new domain sent with the corrected list in one request", async () => {
    seedExtraOrigins(["staging-agency.com", "client.agency.com"]);

    const response = await patch(PROJECT_ID, {
      domain: "agency.com",
      extra_origins: ["staging-agency.com"],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      domain: "agency.com",
      extra_origins: ["staging-agency.com"],
    });
  });

  it("keeps the stored list on a domain change that covers none of it", async () => {
    seedExtraOrigins(["staging-agency.com"]);

    const response = await patch(PROJECT_ID, { domain: "shop.example.org" });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      domain: "shop.example.org",
      extra_origins: ["staging-agency.com"],
    });
  });

  it("checks nothing on a patch holding neither the domain nor the list", async () => {
    // A stored entry the domain covers, which no write through the API leaves.
    seedExtraOrigins(["app.acme.com"]);

    const response = await patch(PROJECT_ID, { shared_review: false });

    expect(response.status).toBe(200);
  });

  it("lets a token restricted to the Project write the list", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    const response = await patch(PROJECT_ID, {
      extra_origins: ["staging-agency.com"],
    });

    expect(response.status).toBe(200);
  });

  it("answers 403 insufficient_scope with projects:read alone", async () => {
    seedToken(["projects:read"]);

    const response = await patch(PROJECT_ID, {
      extra_origins: ["staging-agency.com"],
    });

    expect(response.status).toBe(403);
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/v2/projects/{id} on the Open origins", () => {
  function seedOrigins(extraOrigins: string[], openOrigins: string[]) {
    seedProjectTable([
      {
        ...projectRow(PROJECT_ID, { extraOrigins, openOrigins }),
        domain: "acme.com",
      },
    ]);
  }

  beforeEach(() => seedOrigins(["mysite-*.vercel.app"], []));

  async function refusals(response: Response) {
    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.code).toBe("validation_failed");
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
    return problem.errors?.map(({ pointer, code }) => ({ pointer, code }));
  }

  it("is [] on a Project with none", async () => {
    const response = await patch(PROJECT_ID, {});

    expect(await response.json()).toMatchObject({ open_origins: [] });
  });

  it("replaces the list whole, normalised, duplicates dropped in the order written", async () => {
    seedOrigins(["mysite-*.vercel.app"], ["staging.acme.com"]);

    const response = await patch(PROJECT_ID, {
      open_origins: [
        "https://www.Mysite-Git-*.vercel.app/preview",
        "acme.com",
        "mysite-git-*.vercel.app",
        "*.acme.com",
      ],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      open_origins: ["mysite-git-*.vercel.app", "acme.com", "*.acme.com"],
    });
  });

  it("empties the list on []", async () => {
    seedOrigins([], ["staging.acme.com"]);

    const response = await patch(PROJECT_ID, { open_origins: [] });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ open_origins: [] });
  });

  it("leaves the list alone when the field is absent", async () => {
    seedOrigins([], ["staging.acme.com"]);

    const response = await patch(PROJECT_ID, { name: "Shop" });

    expect(await response.json()).toMatchObject({
      open_origins: ["staging.acme.com"],
    });
  });

  it.each([
    ["not a host", "not a host", "invalid_host"],
    ["localhost", "localhost:3000", "invalid_host"],
    ["two `*`", "*-*.vercel.app", "invalid_host"],
    ["a host outside", "elsewhere.com", "outside_allowed_origins"],
    ["a look-alike of the domain", "evil-acme.com", "outside_allowed_origins"],
    [
      "a pattern wider than its Extra origin",
      "*.vercel.app",
      "outside_allowed_origins",
    ],
    [
      "a subdomain of an Extra origin",
      "app.mysite-x.vercel.app",
      "outside_allowed_origins",
    ],
  ])("refuses %s on its entry", async (_case, entry, code) => {
    const response = await patch(PROJECT_ID, {
      open_origins: ["staging.acme.com", entry],
    });

    expect(await refusals(response)).toEqual([
      { pointer: "#/open_origins/1", code },
    ]);
  });

  it("refuses a pattern inside an exact Extra origin", async () => {
    seedOrigins(["staging-agency.com"], []);

    const response = await patch(PROJECT_ID, {
      open_origins: ["staging-agency.com", "staging-*.com"],
    });

    expect(await refusals(response)).toEqual([
      { pointer: "#/open_origins/1", code: "outside_allowed_origins" },
    ]);
  });

  it("reports faulty Extra origins and Open origins together, each detail naming its entry", async () => {
    const response = await patch(PROJECT_ID, {
      extra_origins: ["mysite-*.vercel.app", "app.acme.com"],
      open_origins: ["elsewhere.com", "bad host"],
    });

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody & {
      errors: { pointer: string; code: string; detail: string }[];
    };
    expect(problem.errors).toEqual([
      {
        pointer: "#/extra_origins/1",
        code: "covered_by_domain",
        detail: expect.stringContaining("`app.acme.com`"),
      },
      {
        pointer: "#/open_origins/0",
        code: "outside_allowed_origins",
        detail: expect.stringContaining("`elsewhere.com`"),
      },
      {
        pointer: "#/open_origins/1",
        code: "invalid_host",
        detail: expect.stringContaining("`bad host`"),
      },
    ]);
  });

  it("checks the Open origins against the Extra origins sent with them", async () => {
    seedOrigins([], []);

    const response = await patch(PROJECT_ID, {
      extra_origins: ["staging-agency.com"],
      open_origins: ["staging-agency.com"],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      extra_origins: ["staging-agency.com"],
      open_origins: ["staging-agency.com"],
    });
  });

  it("refuses a domain that leaves a stored entry outside, on that entry's stored index", async () => {
    seedOrigins([], ["staging.acme.com", "preview.acme.com"]);

    const response = await patch(PROJECT_ID, { domain: "staging.acme.com" });

    expect(await refusals(response)).toEqual([
      { pointer: "#/open_origins/1", code: "outside_allowed_origins" },
    ]);
  });

  it("accepts a new domain sent with the corrected list in one request", async () => {
    seedOrigins([], ["staging.acme.com", "preview.acme.com"]);

    const response = await patch(PROJECT_ID, {
      domain: "staging.acme.com",
      open_origins: ["staging.acme.com"],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      domain: "staging.acme.com",
      open_origins: ["staging.acme.com"],
    });
  });

  it("removes an Extra origin and keeps the Open origin it covered", async () => {
    seedOrigins(["mysite-*.vercel.app"], ["mysite-git-*.vercel.app"]);

    const response = await patch(PROJECT_ID, { extra_origins: [] });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      extra_origins: [],
      open_origins: ["mysite-git-*.vercel.app"],
    });
  });

  it("removes an Extra origin sent with the domain unchanged and keeps the Open origin it covered", async () => {
    seedOrigins(["mysite-*.vercel.app"], ["mysite-git-*.vercel.app"]);

    const response = await patch(PROJECT_ID, {
      domain: "https://www.Acme.com/",
      extra_origins: [],
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      domain: "acme.com",
      extra_origins: [],
      open_origins: ["mysite-git-*.vercel.app"],
    });
  });

  it("changes another field sent with the domain unchanged while a stored entry is outside", async () => {
    seedOrigins([], ["mysite-git-*.vercel.app"]);

    const response = await patch(PROJECT_ID, {
      name: "Shop",
      domain: "acme.com",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      name: "Shop",
      open_origins: ["mysite-git-*.vercel.app"],
    });
  });

  it("lets a token restricted to the Project write the list", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    const response = await patch(PROJECT_ID, {
      open_origins: ["staging.acme.com"],
    });

    expect(response.status).toBe(200);
  });
});

describe("PATCH /api/v2/projects/{id} on the Open origins, against the Plan", () => {
  const TEN = Array.from({ length: 10 }, (_, index) => `s${index}.acme.com`);

  /** A cloud Organization on `plan`, `null` for Free, whose Project holds `openOrigins`. */
  function onPlan(plan: "pro" | "agency" | null, openOrigins: string[]) {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    apiV2Prisma.subscription.findFirst.mockResolvedValue(
      plan === null
        ? null
        : {
            plan,
            status: "active",
            periodEnd: new Date("2099-01-01T00:00:00.000Z"),
          },
    );
    seedProjectTable([
      { ...projectRow(PROJECT_ID, { openOrigins }), domain: "acme.com" },
    ]);
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers 403 plan_feature_unavailable when an entry is added on Free", async () => {
    onPlan(null, []);

    const response = await patch(PROJECT_ID, {
      open_origins: ["staging.acme.com"],
    });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "plan_feature_unavailable",
    );
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("lets Free remove a stored entry and keep the others", async () => {
    onPlan(null, ["a.acme.com", "b.acme.com"]);

    const response = await patch(PROJECT_ID, { open_origins: ["b.acme.com"] });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      open_origins: ["b.acme.com"],
    });
  });

  it("reports validation before the Plan on Free", async () => {
    onPlan(null, []);

    const response = await patch(PROJECT_ID, { open_origins: ["bad host"] });

    expect(response.status).toBe(400);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "validation_failed",
    );
  });

  it("answers 403 plan_limit_reached past the Pro ceiling", async () => {
    onPlan("pro", ["a.acme.com", "b.acme.com", "c.acme.com"]);

    const response = await patch(PROJECT_ID, {
      open_origins: ["a.acme.com", "b.acme.com", "c.acme.com", "d.acme.com"],
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "plan_limit_reached",
      resource: "open_origins",
      limit: 3,
      current: 3,
    });
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("swaps an entry within the Pro ceiling", async () => {
    onPlan("pro", ["a.acme.com", "b.acme.com", "c.acme.com"]);

    const response = await patch(PROJECT_ID, {
      open_origins: ["a.acme.com", "b.acme.com", "d.acme.com"],
    });

    expect(response.status).toBe(200);
  });

  it("with 10 stored on Pro, accepts a removal and refuses a swap", async () => {
    onPlan("pro", TEN);

    const removal = await patch(PROJECT_ID, { open_origins: TEN.slice(1) });
    expect(removal.status).toBe(200);

    onPlan("pro", TEN);
    const swap = await patch(PROJECT_ID, {
      open_origins: [...TEN.slice(1), "new.acme.com"],
    });
    expect(swap.status).toBe(403);
    expect(await swap.json()).toMatchObject({
      code: "plan_limit_reached",
      limit: 3,
      current: 10,
    });
  });

  it("keeps a list above the ceiling when another field changes", async () => {
    onPlan("pro", TEN);

    const response = await patch(PROJECT_ID, { name: "Shop" });

    expect(response.status).toBe(200);
  });

  it("allows 10 on Agency and refuses an 11th", async () => {
    onPlan("agency", []);
    const ten = await patch(PROJECT_ID, { open_origins: TEN });
    expect(ten.status).toBe(200);

    onPlan("agency", TEN);
    const eleven = await patch(PROJECT_ID, {
      open_origins: [...TEN, "new.acme.com"],
    });
    expect(eleven.status).toBe(403);
    expect(await eleven.json()).toMatchObject({ limit: 10 });
  });

  it("refuses no list for its length on a self-hosted instance", async () => {
    onPlan(null, []);
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    const response = await patch(PROJECT_ID, {
      open_origins: [...TEN, "new.acme.com"],
    });

    expect(response.status).toBe(200);
  });
});
