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
  periodEnd?: Date | null;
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
}: {
  subscription?: SubscriptionRow | null;
  feedbacks?: FeedbackRow[];
}) {
  return {
    subscription: {
      findFirst: vi.fn().mockResolvedValue(subscription),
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

describe("getNarratedRecordingAllowance", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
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
    it("gives the pro Plan a three-minute maximum", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({ subscription: { plan: "pro", status: "active" } }),
        ),
      ).resolves.toMatchObject({ allowed: true, maxDurationSeconds: 180 });
    });

    it("gives the agency Plan a five-minute maximum", async () => {
      await expect(
        getNarratedRecordingAllowance(
          "org_1",
          fakeDb({ subscription: { plan: "agency", status: "active" } }),
        ),
      ).resolves.toMatchObject({ allowed: true, maxDurationSeconds: 300 });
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
  });
});
