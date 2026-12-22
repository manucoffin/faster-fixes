import { ForbiddenError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getEmailCeilings } = await import("./get-email-ceilings");

type FakeDb = NonNullable<Parameters<typeof getEmailCeilings>[1]>;

const NOW = new Date("2026-12-15T12:00:00.000Z");

function fakeDb({
  isMember = true,
  subscription = null,
  emailsSent = 0,
  inviteCounter = null,
  override = null,
}: {
  isMember?: boolean;
  subscription?: Record<string, unknown> | null;
  emailsSent?: number;
  inviteCounter?: { count: number; lastRequest: bigint } | null;
  override?: number | null;
} = {}) {
  return {
    member: {
      findFirst: vi
        .fn()
        .mockResolvedValue(isMember ? { id: "member_1" } : null),
    },
    subscription: { findFirst: vi.fn().mockResolvedValue(subscription) },
    organization: {
      findUnique: vi.fn().mockResolvedValue({ emailCeilingOverride: override }),
    },
    emailCeilingUnit: { count: vi.fn().mockResolvedValue(emailsSent) },
    rateLimit: { findUnique: vi.fn().mockResolvedValue(inviteCounter) },
  } as unknown as FakeDb;
}

const INPUT = { organizationId: "org_1", userId: "user_1" };

describe("getEmailCeilings", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("shows both ceilings of the Plan with what is used", async () => {
    const db = fakeDb({
      subscription: {
        plan: "pro",
        status: "active",
        periodStart: new Date("2026-12-03T08:00:00.000Z"),
        createdAt: new Date("2026-06-03T08:00:00.000Z"),
      },
      emailsSent: 412,
      inviteCounter: {
        count: 3,
        lastRequest: BigInt(new Date("2026-12-15T09:00:00.000Z").getTime()),
      },
    });

    await expect(getEmailCeilings(INPUT, db)).resolves.toEqual({
      isCloud: true,
      emailCeiling: {
        limit: 5_000,
        used: 412,
        resetsAt: new Date("2027-01-03T08:00:00.000Z"),
      },
      inviteEmailCeiling: {
        limit: 200,
        used: 3,
        resetsAt: new Date("2026-12-16T09:00:00.000Z"),
      },
    });
  });

  it("shows the free Plan's levels with nothing used", async () => {
    await expect(getEmailCeilings(INPUT, fakeDb())).resolves.toEqual({
      isCloud: true,
      emailCeiling: {
        limit: 100,
        used: 0,
        resetsAt: new Date("2027-01-01T00:00:00.000Z"),
      },
      inviteEmailCeiling: { limit: 20, used: 0, resetsAt: null },
    });
  });

  it("shows an instance administrator's override as the plain limit", async () => {
    await expect(
      getEmailCeilings(INPUT, fakeDb({ emailsSent: 120, override: 2_000 })),
    ).resolves.toMatchObject({
      emailCeiling: { limit: 2_000, used: 120 },
    });
  });

  it("shows no ceiling off the cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");

    await expect(getEmailCeilings(INPUT, fakeDb())).resolves.toEqual({
      isCloud: false,
    });
  });

  it("refuses a User who is not a Member of the Organization", async () => {
    await expect(
      getEmailCeilings(INPUT, fakeDb({ isMember: false })),
    ).rejects.toThrow(ForbiddenError);
  });
});
