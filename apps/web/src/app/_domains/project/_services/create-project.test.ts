import { createOnboardingProject } from "@/app/onboarding/_services/create-onboarding-project";
import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { ForbiddenError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProject } from "./create-project";
import { ExtraOriginsRefusedError } from "../_helpers/extra-origins-refused-error";
import {
  FullProjectCoverageRequiredError,
  ProjectsCeilingReachedError,
} from "../_helpers/project-creation-refused-error";

type FakeDb = NonNullable<Parameters<typeof createProject>[1]>;

const ORGANIZATION_ID = "organization_1";
const FREE_PROJECTS_CEILING = PLAN_LIMITS[SubscriptionPlanName.Free].projects;

/**
 * A Free Organization holding `projectCount` Projects, where `role` is the
 * calling User's Role, `null` for no membership.
 */
function fakeDb({
  role = "owner",
  projectCount = 0,
  existingProject = null,
}: {
  role?: "owner" | "admin" | "member" | null;
  projectCount?: number;
  existingProject?: { id: string; name: string; publicId: string } | null;
} = {}) {
  const db = {
    member: {
      findFirst: vi.fn(
        async ({ where }: { where: { role: string | { in: string[] } } }) => {
          if (role === null) return null;
          const allowed =
            typeof where.role === "string" ? [where.role] : where.role.in;
          return allowed.includes(role)
            ? { id: "member_1", organizationId: ORGANIZATION_ID, role }
            : null;
        },
      ),
    },
    subscription: { findFirst: vi.fn().mockResolvedValue(null) },
    project: {
      count: vi.fn().mockResolvedValue(projectCount),
      findFirst: vi.fn().mockResolvedValue(existingProject),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            name: string;
            domain: string;
            extraOrigins: string[];
            publicId: string;
          };
        }) => ({
          id: "project_new",
          publicId: data.publicId,
          name: data.name,
          domain: data.domain,
          extraOrigins: data.extraOrigins,
          sharedReview: true,
          notifyReviewerOnReply: true,
          notifyReviewerOnResolved: false,
          createdAt: new Date(),
          updatedAt: new Date(),
          widgetConfig: { enabled: true },
        }),
      ),
    },
  };
  return db as typeof db & FakeDb;
}

const input = { name: "Marketing site", domain: "acme.com" };
const member = { kind: "user", userId: "user_1" } as const;
const apiToken = { kind: "api", apiTokenId: "token_1" } as const;

beforeEach(() => {
  // Without the cloud flag every Organization gets the unlimited self-hosted plan.
  vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createProject from the dashboard", () => {
  it.each(["owner", "admin"] as const)(
    "lets an %s create a Project in their Organization",
    async (role) => {
      const db = fakeDb({ role });

      const project = await createProject(
        { ...input, organizationId: ORGANIZATION_ID, actor: member },
        db,
      );

      expect(project).toMatchObject({
        id: "project_new",
        name: "Marketing site",
        domain: "acme.com",
        extraOrigins: [],
        widgetEnabled: true,
      });
      expect(project).not.toHaveProperty("apiKeyHash");
    },
  );

  it.each([["member", "member"] as const, ["no membership", null] as const])(
    "refuses a User with %s",
    async (_case, role) => {
      const db = fakeDb({ role });

      await expect(
        createProject(
          { ...input, organizationId: ORGANIZATION_ID, actor: member },
          db,
        ),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(db.project.create).not.toHaveBeenCalled();
    },
  );

  it("refuses a Member who is neither owner nor admin before looking at the Extra origins", async () => {
    const db = fakeDb({ role: "member" });

    await expect(
      createProject(
        {
          ...input,
          extraOrigins: ["*.vercel.app"],
          organizationId: ORGANIZATION_ID,
          actor: member,
        },
        db,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("refuses Extra origins the domain covers, and creates nothing", async () => {
    const db = fakeDb();

    const refusal = await createProject(
      {
        ...input,
        extraOrigins: ["staging-agency.com", "app.acme.com"],
        organizationId: ORGANIZATION_ID,
        actor: member,
      },
      db,
    ).catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(ExtraOriginsRefusedError);
    expect(refusal).toMatchObject({
      refusals: [
        { index: 1, entry: "app.acme.com", reason: "covered_by_domain" },
      ],
    });
    expect(db.project.create).not.toHaveBeenCalled();
  });

  it("refuses at the Plan's ceiling with the message and the denial the dashboard reads", async () => {
    const db = fakeDb({ projectCount: FREE_PROJECTS_CEILING });

    const refusal = await createProject(
      { ...input, organizationId: ORGANIZATION_ID, actor: member },
      db,
    ).catch((error: unknown) => error);

    expect(refusal).toBeInstanceOf(ProjectsCeilingReachedError);
    expect(refusal).toMatchObject({
      code: "FORBIDDEN",
      message: `You've reached the projects limit for your plan (${FREE_PROJECTS_CEILING}/${FREE_PROJECTS_CEILING}). Upgrade to get more.`,
      reason: "RESOURCE_LIMIT_EXCEEDED",
      metadata: {
        resource: "projects",
        current: FREE_PROJECTS_CEILING,
        limit: FREE_PROJECTS_CEILING,
        planName: SubscriptionPlanName.Free,
      },
    });
    expect(db.project.create).not.toHaveBeenCalled();
  });

  it("has no ceiling on a self-hosted instance", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const db = fakeDb({ projectCount: 500 });

    await createProject(
      { ...input, organizationId: ORGANIZATION_ID, actor: member },
      db,
    );

    expect(db.project.create).toHaveBeenCalledTimes(1);
  });
});

describe("createProject with an API token", () => {
  it("creates in the token's Organization when the token covers every Project", async () => {
    const db = fakeDb({ role: null });

    await createProject(
      {
        ...input,
        organizationId: ORGANIZATION_ID,
        actor: apiToken,
        coversEveryProject: true,
      },
      db,
    );

    expect(db.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: ORGANIZATION_ID }),
      }),
    );
  });

  it("refuses a restricted token before the Plan is read", async () => {
    const db = fakeDb({ projectCount: FREE_PROJECTS_CEILING });

    await expect(
      createProject(
        {
          ...input,
          organizationId: ORGANIZATION_ID,
          actor: apiToken,
          coversEveryProject: false,
        },
        db,
      ),
    ).rejects.toBeInstanceOf(FullProjectCoverageRequiredError);
    expect(db.subscription.findFirst).not.toHaveBeenCalled();
    expect(db.project.count).not.toHaveBeenCalled();
  });

  it("refuses at the Plan's ceiling", async () => {
    const db = fakeDb({ projectCount: FREE_PROJECTS_CEILING });

    await expect(
      createProject(
        {
          ...input,
          organizationId: ORGANIZATION_ID,
          actor: apiToken,
          coversEveryProject: true,
        },
        db,
      ),
    ).rejects.toBeInstanceOf(ProjectsCeilingReachedError);
  });
});

describe("createOnboardingProject", () => {
  it("creates the first Project of the owner's Organization through the same checks", async () => {
    const db = fakeDb();

    const project = await createOnboardingProject(
      { userId: "user_1", ...input },
      db,
    );

    expect(project).toEqual({
      id: "project_new",
      name: "Marketing site",
      publicId: expect.any(String),
    });
    expect(db.project.count).toHaveBeenCalled();
    expect(db.project.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ extraOrigins: [] }),
      }),
    );
  });

  it("returns the existing Project on a refresh, without reading the ceiling", async () => {
    const existing = { id: "project_1", name: "Site", publicId: "proj_abc" };
    const db = fakeDb({
      projectCount: FREE_PROJECTS_CEILING,
      existingProject: existing,
    });

    const project = await createOnboardingProject(
      { userId: "user_1", ...input },
      db,
    );

    expect(project).toEqual(existing);
    expect(db.project.create).not.toHaveBeenCalled();
  });

  it("refuses at the Plan's ceiling like the dashboard", async () => {
    const db = fakeDb({ projectCount: FREE_PROJECTS_CEILING });
    // No Project found by the refresh lookup, yet the count is at the ceiling.

    await expect(
      createOnboardingProject({ userId: "user_1", ...input }, db),
    ).rejects.toBeInstanceOf(ProjectsCeilingReachedError);
  });
});
