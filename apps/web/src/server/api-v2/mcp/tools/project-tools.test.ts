import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  apiTokenRow,
  apiV2Prisma,
  ORGANIZATION_ID,
  OTHER_PROJECT_ID,
  PROJECT_ID,
  projectRow,
  resetApiV2Doubles,
  seedApiToken,
  seedProjects,
} from "../../api-v2-test-doubles";
import {
  chargedKeys,
  connect,
  MEMBER_USER_ID,
  memberCaller,
  texts,
  toolNames,
} from "../mcp-test-client";

vi.mock("@workspace/db", async () => {
  const { apiV2Prisma } = await import("../../api-v2-test-doubles");
  return { prisma: apiV2Prisma };
});

const CREATED_ID = "project_new";
const UPDATED_AT = "2026-12-16T10:00:00.000Z";
const FREE_PROJECTS_CEILING = PLAN_LIMITS[SubscriptionPlanName.Free].projects;

type StoredProject = ReturnType<typeof projectRow>;

type CreateData = {
  name: string;
  domain: string;
  extraOrigins?: string[];
  publicId: string;
  sharedReview?: boolean;
  notifyReviewerOnReply?: boolean;
  notifyReviewerOnResolved?: boolean;
  widgetConfig: { create: { enabled?: boolean } };
};

type UpdateData = Partial<StoredProject> & {
  widgetConfig?: { upsert: { update: { enabled: boolean } } };
};

/** A token holding `scopes`, covering every Project unless `chosenProjectIds`. */
function seedToken(scopes: string[], chosenProjectIds?: string[]) {
  seedApiToken({ ...apiTokenRow(undefined, { chosenProjectIds }), scopes });
}

let rows: StoredProject[];

/** Stores and changes Projects as the database would, defaults included. */
function fakeProjectTable() {
  rows = [projectRow(PROJECT_ID), projectRow(OTHER_PROJECT_ID)];
  seedProjects(rows);
  apiV2Prisma.project.create.mockImplementation(
    async ({ data }: { data: CreateData }) => ({
      id: CREATED_ID,
      publicId: data.publicId,
      name: data.name,
      domain: data.domain,
      extraOrigins: data.extraOrigins ?? [],
      openOrigins: [],
      sharedReview: data.sharedReview ?? true,
      notifyReviewerOnReply: data.notifyReviewerOnReply ?? true,
      notifyReviewerOnResolved: data.notifyReviewerOnResolved ?? false,
      createdAt: new Date(UPDATED_AT),
      updatedAt: new Date(UPDATED_AT),
      widgetConfig: { enabled: data.widgetConfig.create.enabled ?? true },
    }),
  );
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

async function callTool(name: string, args: Record<string, unknown>) {
  const { client } = await connect();
  return client.callTool({ name, arguments: args });
}

beforeEach(() => {
  resetApiV2Doubles();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  // An Agency subscription: no Projects ceiling unless a test says so.
  apiV2Prisma.subscription.findFirst.mockResolvedValue({
    plan: SubscriptionPlanName.Agency,
    status: "active",
    periodEnd: new Date("2099-01-01T00:00:00.000Z"),
  });
  fakeProjectTable();
  seedToken(["projects:write"]);
});

describe("The Project tools a caller sees", () => {
  it("announces create_project and update_project with projects:write to a token covering every Project", async () => {
    const { client } = await connect();

    const { tools } = await client.listTools();

    expect(tools.map(({ name }) => name).sort()).toEqual([
      "create_project",
      "update_project",
    ]);
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      });
    }
  });

  it("hides create_project from a token restricted to some Projects, and keeps update_project", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);
    const { client } = await connect();

    expect(await toolNames(client)).toEqual(["update_project"]);
  });

  it("announces neither without projects:write", async () => {
    seedToken(["projects:read"]);
    const { client } = await connect();

    expect(await toolNames(client)).toEqual(["list_projects"]);
  });

  it("answers create_project called by a restricted token as an unknown tool", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    await expect(
      callTool("create_project", { name: "Site", domain: "acme.com" }),
    ).rejects.toThrow(/create_project not found/);
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });
});

describe("create_project", () => {
  it("creates the Project and answers it whole, public_id included", async () => {
    const result = await callTool("create_project", {
      name: "Marketing site",
      domain: "https://www.Acme.com/pricing",
      widget_enabled: false,
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(texts(result)[0] ?? "")).toEqual({
      id: CREATED_ID,
      public_id: expect.stringMatching(/^proj_/),
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: [],
      open_origins: [],
      widget_enabled: false,
      shared_review: true,
      notify_reviewer_on_reply: true,
      notify_reviewer_on_resolved: false,
      created_at: UPDATED_AT,
      updated_at: UPDATED_AT,
    });
    expect(apiV2Prisma.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: ORGANIZATION_ID }),
      }),
    );
    expect(chargedKeys()).toEqual([`v1:api:write:${ORGANIZATION_ID}`]);
  });

  it("refuses an invalid domain on its field", async () => {
    const result = await callTool("create_project", {
      name: "Site",
      domain: "not a domain",
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toContain("Code: validation_failed");
    expect(text).toContain("- `domain`: Enter a valid domain");
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("creates the Project with its Extra origins, normalised", async () => {
    const result = await callTool("create_project", {
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: [
        "https://Staging-Agency.com/review",
        "mysite-*.vercel.app",
      ],
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(texts(result)[0] ?? "")).toMatchObject({
      extra_origins: ["staging-agency.com", "mysite-*.vercel.app"],
    });
  });

  it("refuses open_origins as an argument and creates nothing", async () => {
    const result = await callTool("create_project", {
      name: "Marketing site",
      domain: "acme.com",
      open_origins: ["staging.acme.com"],
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("open_origins");
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("names each refused Extra origin and creates nothing", async () => {
    const result = await callTool("create_project", {
      name: "Marketing site",
      domain: "acme.com",
      extra_origins: ["*.vercel.app", "staging-agency.com", "app.acme.com"],
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toContain("Code: validation_failed");
    expect(text).toMatch(
      /- `extra_origins\.0`: `\*\.vercel\.app` is too broad.*\(`wildcard_too_broad`\)/,
    );
    expect(text).toMatch(
      /- `extra_origins\.2`: `app\.acme\.com` is already an Allowed origin.*\(`covered_by_domain`\)/,
    );
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("refuses past the Plan's Projects ceiling with plan_limit_reached and its sentence", async () => {
    apiV2Prisma.subscription.findFirst.mockResolvedValue(null);
    apiV2Prisma.project.count.mockResolvedValue(FREE_PROJECTS_CEILING);

    const result = await callTool("create_project", {
      name: "Site",
      domain: "acme.com",
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toContain(
      `The Organization holds ${FREE_PROJECTS_CEILING} Projects, its Plan's ceiling of ${FREE_PROJECTS_CEILING}.`,
    );
    expect(text).toContain("Code: plan_limit_reached");
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
  });

  it("ignores the default Project", async () => {
    const { client } = await connect({ defaultProject: "proj_unknown" });

    const result = await client.callTool({
      name: "create_project",
      arguments: { name: "Site", domain: "acme.com" },
    });

    expect(result.isError).toBeFalsy();
  });
});

describe("update_project", () => {
  it("changes only the arguments sent and answers the whole Project", async () => {
    const result = await callTool("update_project", {
      project_id: PROJECT_ID,
      widget_enabled: false,
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(texts(result)[0] ?? "")).toEqual({
      id: PROJECT_ID,
      public_id: `proj_public_${PROJECT_ID}`,
      name: `Project ${PROJECT_ID}`,
      domain: `https://${PROJECT_ID}.example.com`,
      extra_origins: [],
      open_origins: [],
      widget_enabled: false,
      shared_review: true,
      notify_reviewer_on_reply: true,
      notify_reviewer_on_resolved: false,
      created_at: "2026-09-14T08:00:00.000Z",
      updated_at: UPDATED_AT,
    });
  });

  it("replaces the Extra origins and answers them with the Project", async () => {
    const result = await callTool("update_project", {
      project_id: PROJECT_ID,
      extra_origins: ["staging-agency.com", "mysite-*.vercel.app"],
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(texts(result)[0] ?? "")).toMatchObject({
      extra_origins: ["staging-agency.com", "mysite-*.vercel.app"],
    });
  });

  it("returns the stored Open origins with the Project", async () => {
    rows[0] = projectRow(PROJECT_ID, { openOrigins: ["staging.example.com"] });

    const result = await callTool("update_project", {
      project_id: PROJECT_ID,
      name: "Shop",
    });

    expect(JSON.parse(texts(result)[0] ?? "")).toMatchObject({
      open_origins: ["staging.example.com"],
    });
  });

  it("refuses open_origins as an argument and changes nothing", async () => {
    const result = await callTool("update_project", {
      project_id: PROJECT_ID,
      open_origins: [],
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("open_origins");
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("names each refused Extra origin and changes nothing", async () => {
    const result = await callTool("update_project", {
      project_id: PROJECT_ID,
      extra_origins: ["not a host", "staging-agency.com", "mysite.*"],
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toMatch(
      /- `extra_origins\.0`: `not a host` is not a host.*\(`invalid_host`\)/,
    );
    expect(text).toMatch(
      /- `extra_origins\.2`: `mysite\.\*` is too broad.*\(`wildcard_too_broad`\)/,
    );
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("updates a covered Project for a restricted token", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    const result = await callTool("update_project", {
      project_id: PROJECT_ID,
      name: "Shop",
    });

    expect(result.isError).toBeFalsy();
    expect(JSON.parse(texts(result)[0] ?? "")).toMatchObject({ name: "Shop" });
  });

  it("answers not_found for a Project outside the coverage", async () => {
    seedToken(["projects:write"], [PROJECT_ID]);

    const result = await callTool("update_project", {
      project_id: OTHER_PROJECT_ID,
      name: "Shop",
    });

    expect(result.isError).toBe(true);
    expect(texts(result)[0]).toContain("Code: not_found");
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });

  it("refuses an invalid domain and a blank name on their fields", async () => {
    const result = await callTool("update_project", {
      project_id: PROJECT_ID,
      name: "  ",
      domain: "not a domain",
    });

    expect(result.isError).toBe(true);
    const [text] = texts(result);
    expect(text).toContain("- `name`:");
    expect(text).toContain("- `domain`:");
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });
});

describe("The Project tools with a Member as caller", () => {
  /** The Member holds `role` in the Organization. */
  function seedRole(role: "owner" | "admin" | "member") {
    apiV2Prisma.member.findFirst.mockImplementation(
      async ({
        where,
      }: {
        where: {
          userId: string;
          organizationId: string;
          role?: { in: string[] };
        };
      }) =>
        where.userId === MEMBER_USER_ID &&
        where.organizationId === ORGANIZATION_ID &&
        (!where.role || where.role.in.includes(role))
          ? { id: "member_sam" }
          : null,
    );
  }

  async function callAsMember(name: string, args: Record<string, unknown>) {
    const { client } = await connect({
      caller: memberCaller({ scopes: ["projects:write"] }),
    });
    return client.callTool({ name, arguments: args });
  }

  it("creates and changes a Project for an admin", async () => {
    seedRole("admin");

    const created = await callAsMember("create_project", {
      name: "Docs",
      domain: "docs.client.test",
    });
    const updated = await callAsMember("update_project", {
      project_id: PROJECT_ID,
      name: "Marketing",
    });

    expect(created.isError).toBeFalsy();
    expect(updated.isError).toBeFalsy();
  });

  it("refuses a member, through the domain service, even with projects:write", async () => {
    seedRole("member");

    const created = await callAsMember("create_project", {
      name: "Docs",
      domain: "docs.client.test",
    });
    const updated = await callAsMember("update_project", {
      project_id: PROJECT_ID,
      name: "Marketing",
    });

    expect(texts(created)[0]).toMatch(/Code: forbidden/);
    expect(texts(updated)[0]).toMatch(/Code: forbidden/);
    expect(apiV2Prisma.project.create).not.toHaveBeenCalled();
    expect(apiV2Prisma.project.update).not.toHaveBeenCalled();
  });
});
