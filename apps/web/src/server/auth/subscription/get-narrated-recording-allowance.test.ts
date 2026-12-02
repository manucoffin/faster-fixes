import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getNarratedRecordingAllowance } from "./get-narrated-recording-allowance";

type FakeDb = Parameters<typeof getNarratedRecordingAllowance>[1];

type FeedbackRow = {
  organizationId: string;
  recordingForm: string | null;
  recordingId: string | null;
};

type SubscriptionRow = {
  plan: string;
  status: string;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  createdAt?: Date;
};

type UsageRow = { organizationId: string; createdAt: Date };

type UsageQuery = {
  where: { organizationId: string; createdAt: { gte: Date } };
};

type FeedbackQuery = {
  where: {
    project: { organizationId: string };
    recordingForm: string;
    recordingId: { not: null };
  };
};

function fakeDb({
  subscription = null,
  feedbacks = [],
  usages = [],
}: {
  subscription?: SubscriptionRow | null;
  feedbacks?: FeedbackRow[];
  usages?: UsageRow[];
}) {
  return {
    subscription: {
      findFirst: vi.fn().mockResolvedValue(
        subscription && {
          periodStart: PERIOD_START,
          periodEnd: null,
          createdAt: PERIOD_START,
          ...subscription,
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
    feedback: {
      count: vi.fn(({ where }: FeedbackQuery) =>
        Promise.resolve(
          feedbacks.filter(
            (feedback) =>
              feedback.organizationId === where.project.organizationId &&
              feedback.recordingForm === where.recordingForm &&
              feedback.recordingId !== null,
          ).length,
        ),
      ),
    },
  } as unknown as FakeDb;
}

function narrated(count: number, organizationId = "org_1"): FeedbackRow[] {
  return Array.from({ length: count }, (_, index) => ({
    organizationId,
    recordingForm: "narrated",
    recordingId: `asset_${organizationId}_${index}`,
  }));
}

const DAY = 24 * 60 * 60 * 1000;

// An annual period started on 2026-03-10; "now" is in its ninth month, which
// started on 2026-11-10 and starts again on 2026-12-10.
const PERIOD_START = new Date("2026-03-10T08:00:00.000Z");
const NOW = new Date("2026-12-01T12:00:00.000Z");
const MONTH_STARTED_AT = new Date("2026-11-10T08:00:00.000Z");
const MONTH_STARTS_AGAIN_AT = new Date("2026-12-10T08:00:00.000Z");

/** `count` usage records created this month, by `organizationId`. */
function usedThisMonth(count: number, organizationId = "org_1"): UsageRow[] {
  return Array.from({ length: count }, (_, index) => ({
    organizationId,
    createdAt: new Date(MONTH_STARTED_AT.getTime() + index * 1000),
  }));
}

describe("getNarratedRecordingAllowance", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  describe("free Plan", () => {
    it("allows one more under five, with a one-minute maximum", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({ feedbacks: narrated(4) }),
        ),
      ).resolves.toEqual({
        allowed: true,
        maxDurationSeconds: 60,
        count: { basis: "total", used: 4, limit: 5 },
      });
    });

    it("refuses at five", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({ feedbacks: narrated(5) }),
        ),
      ).resolves.toEqual({
        allowed: false,
        maxDurationSeconds: 60,
        count: { basis: "total", used: 5, limit: 5 },
      });
    });

    it("refuses above five, after a downgrade", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({ feedbacks: narrated(7) }),
        ),
      ).resolves.toMatchObject({
        allowed: false,
        count: { used: 7, limit: 5 },
      });
    });

    it("counts only the narrated Recordings that exist, across Projects, in this Organization", async () => {
      const db = fakeDb({
        feedbacks: [
          ...narrated(4),
          // A removed narrated Recording frees its place.
          {
            organizationId: "org_1",
            recordingForm: "narrated",
            recordingId: null,
          },
          // An automatic Recording and a Feedback with none do not count.
          {
            organizationId: "org_1",
            recordingForm: "automatic",
            recordingId: "a",
          },
          { organizationId: "org_1", recordingForm: null, recordingId: null },
          ...narrated(5, "org_2"),
        ],
      });

      await expect(
        getNarratedRecordingAllowance("org_1", db),
      ).resolves.toMatchObject({
        allowed: true,
        count: { used: 4 },
      });
      expect(db.feedback.count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          project: { organizationId: "org_1" },
        }),
      });
    });
  });

  describe("paid Plans", () => {
    it.each([
      { plan: "pro", limit: 50, maxDurationSeconds: 180 },
      { plan: "agency", limit: 200, maxDurationSeconds: 300 },
    ])(
      "allows the $plan Plan under its count of $limit this month",
      async ({ plan, limit, maxDurationSeconds }) => {
        await expect(
          getNarratedRecordingAllowance(
            "org_1",
            fakeDb({
              subscription: { plan, status: "active" },
              usages: usedThisMonth(limit - 1),
            }),
          ),
        ).resolves.toEqual({
          allowed: true,
          maxDurationSeconds,
          count: {
            basis: "month",
            used: limit - 1,
            limit,
            monthStartedAt: MONTH_STARTED_AT,
            monthStartsAgainAt: MONTH_STARTS_AGAIN_AT,
          },
        });
      },
    );

    it.each([
      { plan: "pro", limit: 50 },
      { plan: "agency", limit: 200 },
    ])("refuses the $plan Plan at its count", async ({ plan, limit }) => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan, status: "active" },
            usages: usedThisMonth(limit),
          }),
        ),
      ).resolves.toMatchObject({
        allowed: false,
        count: { basis: "month", used: limit, limit },
      });
    });

    it.each([
      { plan: "pro", limit: 50 },
      { plan: "agency", limit: 200 },
    ])("refuses the $plan Plan above its count", async ({ plan, limit }) => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan, status: "active" },
            usages: usedThisMonth(limit + 3),
          }),
        ),
      ).resolves.toMatchObject({
        allowed: false,
        count: { used: limit + 3, limit },
      });
    });

    it("leaves out a record from the month before and another Organization's", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan: "pro", status: "active" },
            usages: [
              ...usedThisMonth(49),
              {
                organizationId: "org_1",
                createdAt: new Date(MONTH_STARTED_AT.getTime() - 1),
              },
              ...usedThisMonth(10, "org_2"),
            ],
          }),
        ),
      ).resolves.toMatchObject({ allowed: true, count: { used: 49 } });
    });

    it("still counts a record whose Feedback is gone", async () => {
      // No narrated Feedback exists any more: the paid rule reads only the
      // usage records, which outlive it.
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan: "pro", status: "active" },
            feedbacks: [],
            usages: usedThisMonth(50),
          }),
        ),
      ).resolves.toMatchObject({ allowed: false, count: { used: 50 } });
    });

    it("refuses after a downgrade to pro with more used than its count", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan: "pro", status: "active" },
            usages: usedThisMonth(120),
          }),
        ),
      ).resolves.toEqual({
        allowed: false,
        maxDurationSeconds: 180,
        count: {
          basis: "month",
          used: 120,
          limit: 50,
          monthStartedAt: MONTH_STARTED_AT,
          monthStartsAgainAt: MONTH_STARTS_AGAIN_AT,
        },
      });
    });

    it("keeps this month's records counted after an upgrade, under the new count", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan: "agency", status: "active" },
            usages: usedThisMonth(50),
          }),
        ),
      ).resolves.toMatchObject({
        allowed: true,
        count: { used: 50, limit: 200 },
      });
    });

    it("moves the month with a new period start", async () => {
      const periodStart = new Date("2026-11-28T00:00:00.000Z");

      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan: "agency", status: "active", periodStart },
            // Created before the new period started: no longer counted.
            usages: usedThisMonth(200),
          }),
        ),
      ).resolves.toMatchObject({
        allowed: true,
        count: {
          used: 0,
          monthStartedAt: periodStart,
          monthStartsAgainAt: new Date("2026-12-28T00:00:00.000Z"),
        },
      });
    });

    it("anchors the month on the Subscription's creation when it has no period start", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: {
              plan: "pro",
              status: "trialing",
              periodStart: null,
              createdAt: new Date("2026-11-20T00:00:00.000Z"),
            },
          }),
        ),
      ).resolves.toMatchObject({
        count: {
          monthStartedAt: new Date("2026-11-20T00:00:00.000Z"),
          monthStartsAgainAt: new Date("2026-12-20T00:00:00.000Z"),
        },
      });
    });
  });

  describe("Subscription states", () => {
    it("grants the Plan in trial", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan: "pro", status: "trialing" },
            feedbacks: narrated(5),
          }),
        ),
      ).resolves.toMatchObject({ allowed: true, maxDurationSeconds: 180 });
    });

    it("grants the Plan when cancelled within its paid period", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: {
              plan: "agency",
              status: "canceled",
              periodEnd: new Date(Date.now() + DAY),
            },
            feedbacks: narrated(5),
          }),
        ),
      ).resolves.toMatchObject({ allowed: true, maxDurationSeconds: 300 });
    });

    it("falls to the free rule once the Subscription ended", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: {
              plan: "pro",
              status: "canceled",
              periodEnd: new Date(Date.now() - DAY),
            },
            feedbacks: narrated(5),
          }),
        ),
      ).resolves.toEqual({
        allowed: false,
        maxDurationSeconds: 60,
        count: { basis: "total", used: 5, limit: 5 },
      });
    });

    it("falls to the free rule while past due", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({
            subscription: { plan: "pro", status: "past_due" },
            feedbacks: narrated(5),
          }),
        ),
      ).resolves.toEqual({
        allowed: false,
        maxDurationSeconds: 60,
        count: { basis: "total", used: 5, limit: 5 },
      });
    });
  });

  it("allows five minutes off the cloud without reading a Subscription", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const db = fakeDb({ feedbacks: narrated(50) });

    await expect(getNarratedRecordingAllowance("org_1", db)).resolves.toEqual({
      allowed: true,
      maxDurationSeconds: 300,
      count: null,
    });
    expect(db.subscription.findFirst).not.toHaveBeenCalled();
    expect(db.feedback.count).not.toHaveBeenCalled();
    expect(db.narratedRecordingUsage.count).not.toHaveBeenCalled();
  });
});
