import { ForbiddenError } from "@/server/errors/domain-errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getNarratedRecordingUsage } from "./get-narrated-recording-usage";

type FakeDb = NonNullable<Parameters<typeof getNarratedRecordingUsage>[1]>;

// An annual period started on 2026-03-10; "now" is in its ninth month, which
// starts again on 2026-12-10.
const PERIOD_START = new Date("2026-03-10T08:00:00.000Z");
const NOW = new Date("2026-12-01T12:00:00.000Z");
const MONTH_STARTED_AT = new Date("2026-11-10T08:00:00.000Z");
const MONTH_STARTS_AGAIN_AT = new Date("2026-12-10T08:00:00.000Z");

type UsageQuery = {
  where: { organizationId: string; createdAt: { gte: Date } };
};

type FeedbackQuery = { where: { project: { organizationId: string } } };

function fakeDb({
  plan = null as "pro" | "agency" | null,
  membership = { id: "member_1" } as { id: string } | null,
  narratedFeedbacks = [] as string[],
  usages = [] as { organizationId: string; createdAt: Date }[],
} = {}) {
  return {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    subscription: {
      findFirst: vi.fn().mockResolvedValue(
        plan && {
          plan,
          status: "active",
          periodStart: PERIOD_START,
          periodEnd: null,
          createdAt: PERIOD_START,
        },
      ),
    },
    narratedRecordingUsage: {
      count: vi.fn(({ where }: UsageQuery) =>
        Promise.resolve(
          usages.filter(
            (usage) =>
              usage.organizationId === where.organizationId &&
              usage.createdAt >= where.createdAt.gte,
          ).length,
        ),
      ),
    },
    // Each entry is the Organization of a Feedback with a narrated Recording
    // that exists.
    feedback: {
      count: vi.fn(({ where }: FeedbackQuery) =>
        Promise.resolve(
          narratedFeedbacks.filter(
            (organizationId) => organizationId === where.project.organizationId,
          ).length,
        ),
      ),
    },
  } as unknown as FakeDb;
}

function usedThisMonth(count: number, organizationId = "org_1") {
  return Array.from({ length: count }, (_, index) => ({
    organizationId,
    createdAt: new Date(MONTH_STARTED_AT.getTime() + index * 1000),
  }));
}

const input = { organizationId: "org_1", userId: "user_1" };

describe("getNarratedRecordingUsage", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("answers the month's numbers and the date it starts again on a paid Plan", async () => {
    const db = fakeDb({
      plan: "pro",
      usages: [
        ...usedThisMonth(42),
        ...usedThisMonth(3, "org_2"),
        // Created the month before: no longer counted.
        {
          organizationId: "org_1",
          createdAt: new Date("2026-11-09T00:00:00Z"),
        },
      ],
    });

    await expect(getNarratedRecordingUsage(input, db)).resolves.toEqual({
      isCloud: true,
      plan: "pro",
      basis: "month",
      used: 42,
      limit: 50,
      reached: false,
      startsAgainAt: MONTH_STARTS_AGAIN_AT,
      maxDurationSeconds: 180,
    });
  });

  it("answers reached at the agency count", async () => {
    await expect(
      getNarratedRecordingUsage(
        input,
        fakeDb({ plan: "agency", usages: usedThisMonth(200) }),
      ),
    ).resolves.toMatchObject({
      plan: "agency",
      used: 200,
      limit: 200,
      reached: true,
      maxDurationSeconds: 300,
    });
  });

  it("answers the total with no date on the free Plan", async () => {
    await expect(
      getNarratedRecordingUsage(
        input,
        fakeDb({ narratedFeedbacks: ["org_1", "org_1", "org_1", "org_2"] }),
      ),
    ).resolves.toEqual({
      isCloud: true,
      plan: "free",
      basis: "total",
      used: 3,
      limit: 5,
      reached: false,
      startsAgainAt: null,
      maxDurationSeconds: 60,
    });
  });

  it("answers reached at five on the free Plan", async () => {
    await expect(
      getNarratedRecordingUsage(
        input,
        fakeDb({ narratedFeedbacks: Array(5).fill("org_1") }),
      ),
    ).resolves.toMatchObject({ used: 5, limit: 5, reached: true });
  });

  it("answers isCloud false alone off cloud", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const db = fakeDb({ plan: "pro", usages: usedThisMonth(50) });

    await expect(getNarratedRecordingUsage(input, db)).resolves.toEqual({
      isCloud: false,
    });
  });

  it("refuses a non-Member", async () => {
    await expect(
      getNarratedRecordingUsage(input, fakeDb({ membership: null })),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
