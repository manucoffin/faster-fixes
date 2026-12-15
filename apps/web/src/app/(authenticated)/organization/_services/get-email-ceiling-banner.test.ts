import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getEmailCeilingBanner } from "./get-email-ceiling-banner";

type FakeDb = NonNullable<Parameters<typeof getEmailCeilingBanner>[1]>;

// Free Plan: the period is the UTC calendar month.
const NOW = new Date("2026-12-15T12:00:00.000Z");

function fakeDb({
  role = "owner" as string | null,
  emailsSent = 100,
  override = null as number | null,
} = {}) {
  return {
    member: {
      findFirst: vi.fn(
        async ({ where }: { where: { role: { in: string[] } } }) =>
          role && where.role.in.includes(role) ? { id: "member_1" } : null,
      ),
    },
    subscription: { findFirst: vi.fn().mockResolvedValue(null) },
    organization: {
      findUnique: vi.fn().mockResolvedValue({ emailCeilingOverride: override }),
    },
    emailCeilingUnit: { count: vi.fn().mockResolvedValue(emailsSent) },
  } as unknown as FakeDb;
}

const INPUT = { organizationId: "org_1", userId: "user_1" };

describe("getEmailCeilingBanner", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it.each(["owner", "admin"])(
    "shows the banner with the reset date to an %s once the ceiling is reached",
    async (role) => {
      await expect(
        getEmailCeilingBanner(INPUT, fakeDb({ role })),
      ).resolves.toEqual({
        show: true,
        resetsAt: new Date("2027-01-01T00:00:00.000Z"),
      });
    },
  );

  it("shows no banner to a member, nor to a User outside the Organization", async () => {
    await expect(
      getEmailCeilingBanner(INPUT, fakeDb({ role: "member" })),
    ).resolves.toEqual({ show: false });
    await expect(
      getEmailCeilingBanner(INPUT, fakeDb({ role: null })),
    ).resolves.toEqual({ show: false });
  });

  it("shows no banner below the ceiling", async () => {
    await expect(
      getEmailCeilingBanner(INPUT, fakeDb({ emailsSent: 99 })),
    ).resolves.toEqual({ show: false });
  });

  it("goes when an override raises the ceiling", async () => {
    await expect(
      getEmailCeilingBanner(INPUT, fakeDb({ override: 500 })),
    ).resolves.toEqual({ show: false });
  });

  it("shows no banner off the cloud, where there is no ceiling", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    await expect(
      getEmailCeilingBanner(INPUT, fakeDb({ emailsSent: 10_000 })),
    ).resolves.toEqual({ show: false });
  });
});
