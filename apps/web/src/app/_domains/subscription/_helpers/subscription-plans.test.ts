import { describe, expect, it } from "vitest";
import {
  PLAN_FEATURES,
  PLAN_LIMITS,
  SubscriptionPlanName,
} from "./subscription-plans";

const PLANS = Object.values(SubscriptionPlanName);

describe("PLAN_FEATURES", () => {
  it.each(PLANS)(
    "gives the %s Plan one narrated Recording line with its count and duration",
    (plan) => {
      const limits = PLAN_LIMITS[plan];
      const minutes = limits.narratedRecordingMaxDurationSeconds / 60;
      const lines = PLAN_FEATURES[plan].filter(({ label }) =>
        /narrated recording/i.test(label),
      );

      expect(lines).toHaveLength(1);
      expect(lines[0]?.label).toContain(`${limits.narratedRecordings} `);
      expect(lines[0]?.label).toMatch(
        new RegExp(String.raw`\bup to ${minutes} minutes?\b`),
      );
      expect(lines[0]?.highlighted).toBe(false);
    },
  );

  it("gives no Plan a line for transcription", () => {
    const labels = PLANS.flatMap((plan) =>
      PLAN_FEATURES[plan].map(({ label }) => label),
    );

    expect(labels.filter((label) => /transcri/i.test(label))).toEqual([]);
  });

  it("lists webhooks on Pro only, the one line linking to the docs", () => {
    const linked = PLANS.flatMap((plan) =>
      PLAN_FEATURES[plan]
        .filter(({ href }) => href !== undefined)
        .map(({ label, href }) => ({ plan, label, href })),
    );

    expect(linked).toEqual([
      {
        plan: SubscriptionPlanName.Pro,
        label: "Webhooks",
        href: "/docs/webhooks/overview",
      },
    ]);
  });
});

describe("PLAN_LIMITS", () => {
  it.each([
    [SubscriptionPlanName.Free, false],
    [SubscriptionPlanName.Pro, true],
    [SubscriptionPlanName.Agency, true],
  ])("gates webhooks on the %s Plan to %s", (plan, webhooks) => {
    expect(PLAN_LIMITS[plan].webhooks).toBe(webhooks);
  });
});
