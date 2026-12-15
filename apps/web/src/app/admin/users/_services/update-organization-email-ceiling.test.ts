import {
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEmailCeiling } from "@/server/auth/subscription";
import { updateOrganizationEmailCeiling } from "./update-organization-email-ceiling";

type FakeDb = NonNullable<Parameters<typeof updateOrganizationEmailCeiling>[1]>;

const NOW = new Date("2026-12-15T12:00:00.000Z");

// One Organization whose override the service writes and the Email ceiling
// reads back, on the Plan the test gives it.
function fakeWorld({
  exists = true,
  plan = null as "pro" | "agency" | null,
  emailsSent = 0,
} = {}) {
  const state = { override: null as number | null, plan };
  const db = {
    organization: {
      findUnique: vi.fn(async () =>
        exists ? { id: "org_1", emailCeilingOverride: state.override } : null,
      ),
      update: vi.fn(
        async ({ data }: { data: { emailCeilingOverride: number | null } }) => {
          state.override = data.emailCeilingOverride;
          return { id: "org_1", emailCeilingOverride: state.override };
        },
      ),
    },
    subscription: {
      findFirst: vi.fn(async () =>
        state.plan
          ? {
              plan: state.plan,
              status: "active",
              periodStart: new Date("2026-12-03T08:00:00.000Z"),
              createdAt: new Date("2026-06-03T08:00:00.000Z"),
            }
          : null,
      ),
    },
    emailCeilingUnit: { count: vi.fn().mockResolvedValue(emailsSent) },
  } as unknown as FakeDb;
  return { db, state };
}

describe("updateOrganizationEmailCeiling", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("replaces the Plan's level at once, upward", async () => {
    const { db } = fakeWorld({ emailsSent: 100 });
    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      allowed: false,
    });

    await updateOrganizationEmailCeiling(
      { organizationId: "org_1", override: 1_000 },
      db,
    );

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      allowed: true,
      limit: 1_000,
    });
  });

  it("replaces the Plan's level at once, downward", async () => {
    const { db } = fakeWorld({ plan: "agency", emailsSent: 60 });

    await updateOrganizationEmailCeiling(
      { organizationId: "org_1", override: 50 },
      db,
    );

    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      allowed: false,
      limit: 50,
    });
  });

  it("survives a Plan change, and clearing it gives the Plan's level back", async () => {
    const { db, state } = fakeWorld();
    await updateOrganizationEmailCeiling(
      { organizationId: "org_1", override: 300 },
      db,
    );

    state.plan = "pro";
    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      limit: 300,
    });

    await updateOrganizationEmailCeiling(
      { organizationId: "org_1", override: null },
      db,
    );
    await expect(getEmailCeiling("org_1", db)).resolves.toMatchObject({
      limit: 5_000,
    });
  });

  it("refuses an unknown Organization", async () => {
    const { db } = fakeWorld({ exists: false });

    await expect(
      updateOrganizationEmailCeiling(
        { organizationId: "org_1", override: 10 },
        db,
      ),
    ).rejects.toThrow(NotFoundError);
  });

  it("refuses off the cloud, where there is no ceiling", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const { db, state } = fakeWorld();

    await expect(
      updateOrganizationEmailCeiling(
        { organizationId: "org_1", override: 10 },
        db,
      ),
    ).rejects.toThrow(PreconditionFailedError);
    expect(state.override).toBeNull();
  });
});
