import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  apiV2Request,
  ORGANIZATION_ID,
  PROJECT_ID,
  resetApiV2Doubles,
  seedApiToken,
} from "../api-v2-test-doubles";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const { apiV2App } = await import("../app");

const CREATED_ID = "project_new";
const FREE_PROJECTS_CEILING = PLAN_LIMITS[SubscriptionPlanName.Free].projects;

type CreateData = {
  name: string;
  domain: string;
  extraOrigins?: string[];
  openOrigins?: string[];
  publicId: string;
  apiKeyHash: string;
  organizationId: string;
  sharedReview?: boolean;
  notifyReviewerOnReply?: boolean;
  notifyReviewerOnResolved?: boolean;
  widgetConfig: { create: { enabled?: boolean } };
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

/** Stores the Project as the database would, defaults included. */
function fakeProjectCreate() {
  apiV2Prisma.project.create.mockImplementation(
    async ({ data }: { data: CreateData }) => ({
      id: CREATED_ID,
      publicId: data.publicId,
      name: data.name,
      domain: data.domain,
      extraOrigins: data.extraOrigins ?? [],
      openOrigins: data.openOrigins ?? [],
      sharedReview: data.sharedReview ?? true,
      notifyReviewerOnReply: data.notifyReviewerOnReply ?? true,
      notifyReviewerOnResolved: data.notifyReviewerOnResolved ?? false,
      createdAt: new Date("2026-12-15T10:00:00.000Z"),
      updatedAt: new Date("2026-12-15T10:00:00.000Z"),
      widgetConfig: { enabled: data.widgetConfig.create.enabled ?? true },
    }),
  );
}

function post(body: unknown, headers?: Record<string, string>) {
  return apiV2App.request(
    apiV2Request("/projects", { method: "POST", body, headers }),
  );
}

type ResponseBody = Record<string, unknown> & {
  code: string;
  detail: string;
  errors?: { pointer: string; code: string }[];
};

beforeEach(() => {
  resetApiV2Doubles();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  // An Agency subscription: no Projects ceiling unless a test says so.
  apiV2Prisma.subscription.findFirst.mockResolvedValue({
    plan: SubscriptionPlanName.Agency,
    status: "active",
    periodEnd: new Date("2099-01-01T00:00:00.000Z"),
  });
  fakeProjectCreate();
  seedToken(["projects:write"]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/v2/projects", () => {
  it("creates the Project with the dashboard's defaults and answers 201 with a Location", async () => {
    const response = await post({
      name: "Marketing site",
      domain: "acme.com",
    });

    expect(response.status).toBe(201);
    expect(response.headers.get("Location")).toBe(
      `/api/v2/projects/${CREATED_ID}`,
    );
    const body = (await response.json()) as ResponseBody;
    expect(body).toEqual({
      id: CREATED_ID,
      public_id: expect.any(String),
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: [],
      open_origins: [],
      widget_enabled: true,
      shared_review: true,
      notify_reviewer_on_reply: true,
      notify_reviewer_on_resolved: false,
      created_at: "2026-12-15T10:00:00.000Z",
      updated_at: "2026-12-15T10:00:00.000Z",
    });
    expect(JSON.stringify(body)).not.toContain("legacy");
    expect(apiV2Prisma.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: ORGANIZATION_ID }),
      }),
    );
  });

  it("stores the settings it is sent", async () => {
    const response = await post({
      name: "Marketing site",
      domain: "acme.com",
      widget_enabled: false,
      shared_review: false,
      notify_reviewer_on_reply: false,
      notify_reviewer_on_resolved: true,
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      widget_enabled: false,
      shared_review: false,
      notify_reviewer_on_reply: false,
      notify_reviewer_on_resolved: true,
    });
  });

  it("accepts a URL as the domain and returns it normalised", async () => {
    const response = await post({
      name: "Marketing site",
      domain: "HTTPS://www.Acme.com:8080/pricing?plan=pro",
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ domain: "acme.com" });
  });

  it("lets two Projects share a domain", async () => {
    const first = await post({ name: "Marketing site", domain: "acme.com" });
    const second = await post({ name: "Staging", domain: "acme.com" });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
  });

  it("stores the Extra origins sent, normalised and without duplicates", async () => {
    const response = await post({
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: [
        "https://www.Staging-Agency.com/review",
        "mysite-*.vercel.app",
        "staging-agency.com:8443",
      ],
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      extra_origins: ["staging-agency.com", "mysite-*.vercel.app"],
    });
  });

  it("checks the Extra origins against the domain sent with them", async () => {
    const response = await post({
      name: "Agency staging",
      domain: "agency.com",
      extra_origins: ["staging-agency.com", "client.agency.com"],
    });

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.errors).toEqual([
      {
        pointer: "#/extra_origins/1",
        code: "covered_by_domain",
        detail: expect.stringContaining("`client.agency.com`"),
      },
    ]);
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("points at every faulty Extra origin with the codes of an update, and creates nothing", async () => {
    const response = await post({
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: [
        "not a host",
        "*.vercel.app",
        "a.agency.com",
        "b.agency.com",
        "c.agency.com",
        "d.agency.com",
      ],
    });

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.code).toBe("validation_failed");
    expect(
      problem.errors?.map(({ pointer, code }) => ({ pointer, code })),
    ).toEqual([
      { pointer: "#/extra_origins/0", code: "invalid_host" },
      { pointer: "#/extra_origins/1", code: "wildcard_too_broad" },
      { pointer: "#/extra_origins/5", code: "too_big" },
    ]);
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("stores the Open origins sent, normalised, inside the domain and the Extra origins sent with them", async () => {
    const response = await post({
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: ["mysite-*.vercel.app"],
      open_origins: [
        "https://Mysite-Git-*.vercel.app/pr/12",
        "staging.acme.com",
        "mysite-git-*.vercel.app",
      ],
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      open_origins: ["mysite-git-*.vercel.app", "staging.acme.com"],
    });
  });

  it("reports faulty Extra origins and Open origins together, and creates nothing", async () => {
    const response = await post({
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: ["*.vercel.app"],
      open_origins: ["not a host", "elsewhere.com"],
    });

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(
      problem.errors?.map(({ pointer, code }) => ({ pointer, code })),
    ).toEqual([
      { pointer: "#/extra_origins/0", code: "wildcard_too_broad" },
      { pointer: "#/open_origins/0", code: "invalid_host" },
      { pointer: "#/open_origins/1", code: "outside_allowed_origins" },
    ]);
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it.each([
    [
      "`null` on extra_origins",
      { name: "Site", domain: "acme.com", extra_origins: null },
      "#/extra_origins",
    ],
    [
      "an Extra origin that is not text",
      { name: "Site", domain: "acme.com", extra_origins: [42] },
      "#/extra_origins/0",
    ],
    [
      "`null` on open_origins",
      { name: "Site", domain: "acme.com", open_origins: null },
      "#/open_origins",
    ],
    ["an invalid domain", { name: "Site", domain: "not a domain" }, "#/domain"],
    ["a missing domain", { name: "Site" }, "#/domain"],
    ["a blank name", { name: "  ", domain: "acme.com" }, "#/name"],
    [
      "a setting that is not a boolean",
      { name: "Site", domain: "acme.com", shared_review: null },
      "#/shared_review",
    ],
    [
      "a read-only field",
      { name: "Site", domain: "acme.com", public_id: "proj_mine" },
      "#/public_id",
    ],
  ])("answers 400 on its field for %s", async (_case, body, pointer) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    const problem = (await response.json()) as ResponseBody;
    expect(problem.code).toBe("validation_failed");
    expect(problem.errors?.map((error) => error.pointer)).toContain(pointer);
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("refuses a token restricted to some Projects before the Plan is looked at", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    const response = await post({ name: "Site", domain: "acme.com" });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "full_project_coverage_required",
    );
    expect(apiV2Prisma.project.count).not.toHaveBeenCalled();
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("answers 403 plan_limit_reached with the figures at the Plan's ceiling", async () => {
    apiV2Prisma.subscription.findFirst.mockResolvedValue(null);
    apiV2Prisma.project.count.mockResolvedValue(FREE_PROJECTS_CEILING);

    const response = await post({ name: "Site", domain: "acme.com" });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "plan_limit_reached",
      resource: "projects",
      limit: FREE_PROJECTS_CEILING,
      current: FREE_PROJECTS_CEILING,
    });
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("answers 403 plan_feature_unavailable for an Open origin on Free, and creates nothing", async () => {
    apiV2Prisma.subscription.findFirst.mockResolvedValue(null);

    const response = await post({
      name: "Site",
      domain: "acme.com",
      open_origins: ["staging.acme.com"],
    });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "plan_feature_unavailable",
    );
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("answers 400 for an invalid Open origin on Free, before the Plan", async () => {
    apiV2Prisma.subscription.findFirst.mockResolvedValue(null);

    const response = await post({
      name: "Site",
      domain: "acme.com",
      open_origins: ["bad host"],
    });

    expect(response.status).toBe(400);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "validation_failed",
    );
  });

  it("answers 403 plan_limit_reached for more Open origins than Pro allows", async () => {
    apiV2Prisma.subscription.findFirst.mockResolvedValue({
      plan: SubscriptionPlanName.Pro,
      status: "active",
      periodEnd: new Date("2099-01-01T00:00:00.000Z"),
    });

    const response = await post({
      name: "Site",
      domain: "acme.com",
      open_origins: ["a.acme.com", "b.acme.com", "c.acme.com", "d.acme.com"],
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "plan_limit_reached",
      resource: "open_origins",
      limit: 3,
      current: 0,
    });
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("has no ceiling on a self-hosted instance", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    apiV2Prisma.subscription.findFirst.mockResolvedValue(null);
    apiV2Prisma.project.count.mockResolvedValue(500);

    const response = await post({ name: "Site", domain: "acme.com" });

    expect(response.status).toBe(201);
  });

  it("answers 403 insufficient_scope without projects:write", async () => {
    seedToken(["projects:read"]);

    const response = await post({ name: "Site", domain: "acme.com" });

    expect(response.status).toBe(403);
    expect(((await response.json()) as ResponseBody).code).toBe(
      "insufficient_scope",
    );
  });

  it("replays the first answer for the same Idempotency-Key and creates once", async () => {
    const headers = { "Idempotency-Key": "create-acme-site" };
    const body = { name: "Marketing site", domain: "acme.com" };

    const first = await post(body, headers);
    const replay = await post(body, headers);

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.headers.get("Idempotent-Replayed")).toBe("true");
    expect(replay.headers.get("Location")).toBe(
      `/api/v2/projects/${CREATED_ID}`,
    );
    expect(await replay.json()).toEqual(await first.json());
    expect(apiV2Prisma.project.create).toHaveBeenCalledTimes(1);
  });
});
