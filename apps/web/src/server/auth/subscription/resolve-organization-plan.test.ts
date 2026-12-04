import {
  SubscriptionPlanName,
  SubscriptionStatus,
} from "@/app/_domains/subscription";
import type { PrismaClient, Subscription } from "@workspace/db/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveOrganizationPlan } from "./resolve-organization-plan";

const DAY = 24 * 60 * 60 * 1000;

function prismaWith(subscription: Partial<Subscription> | null) {
  return {
    subscription: { findFirst: async () => subscription },
  } as unknown as PrismaClient;
}

function resolve(subscription: Partial<Subscription> | null) {
  return resolveOrganizationPlan("org_1", prismaWith(subscription));
}

describe("resolveOrganizationPlan, webhooks", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("gives webhooks to an active Pro subscription", async () => {
    const plan = await resolve({
      plan: SubscriptionPlanName.Pro,
      status: SubscriptionStatus.Active,
    });
    expect(plan.limits.webhooks).toBe(true);
  });

  it("keeps webhooks during a trial", async () => {
    const plan = await resolve({
      plan: SubscriptionPlanName.Pro,
      status: SubscriptionStatus.Trialing,
    });
    expect(plan.limits.webhooks).toBe(true);
  });

  it("keeps webhooks for a cancelled subscription within its paid period", async () => {
    const plan = await resolve({
      plan: SubscriptionPlanName.Agency,
      status: SubscriptionStatus.Canceled,
      periodEnd: new Date(Date.now() + DAY),
    });
    expect(plan.limits.webhooks).toBe(true);
  });

  it("drops webhooks once a cancelled subscription's period has ended", async () => {
    const plan = await resolve({
      plan: SubscriptionPlanName.Agency,
      status: SubscriptionStatus.Canceled,
      periodEnd: new Date(Date.now() - DAY),
    });
    expect(plan.limits.webhooks).toBe(false);
  });

  it("gives no webhooks to an Organization without a subscription", async () => {
    const plan = await resolve(null);
    expect(plan.limits.webhooks).toBe(false);
  });

  it("gives webhooks to a self-hosted instance, without a subscription", async () => {
    vi.stubEnv("NEXT_PUBLIC_IS_CLOUD", "false");
    const plan = await resolve(null);
    expect(plan.limits.webhooks).toBe(true);
  });
});
