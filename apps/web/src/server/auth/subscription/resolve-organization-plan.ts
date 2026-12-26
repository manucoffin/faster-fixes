import {
  PLAN_LIMITS,
  type PlanLimits,
  SubscriptionPlanName,
  SubscriptionStatus,
} from "@/app/_domains/subscription";
import { isCloud } from "@/utils/environment/env";
import type { Prisma, Subscription } from "@workspace/db/types";

export type ResolvedPlan = {
  planName: SubscriptionPlanName;
  limits: PlanLimits;
  status: SubscriptionStatus | null;
  subscription: Subscription | null;
  isFreePlan: boolean;
};

// `past_due` keeps the Plan while Stripe retries the payment: a refused card
// must not suspend what the Plan includes before the Subscription ends.
const PLAN_GRANTING_STATUSES = new Set<string>([
  SubscriptionStatus.Active,
  SubscriptionStatus.Trialing,
  SubscriptionStatus.PastDue,
]);

export async function resolveOrganizationPlan(
  organizationId: string,
  // A transaction client too, so a check can run under the lock it holds.
  prisma: Prisma.TransactionClient,
): Promise<ResolvedPlan> {
  // Self-hosted instances get full access without billing
  if (!isCloud()) {
    return {
      planName: SubscriptionPlanName.Agency,
      limits: PLAN_LIMITS[SubscriptionPlanName.Agency],
      status: SubscriptionStatus.Active,
      subscription: null,
      isFreePlan: false,
    };
  }
  const subscription = await prisma.subscription.findFirst({
    where: { referenceId: organizationId },
    orderBy: { createdAt: "desc" },
  });

  if (!subscription) {
    return buildFreePlan(null);
  }

  const status = subscription.status as SubscriptionStatus | null;

  if (!status) {
    return buildFreePlan(subscription);
  }

  if (PLAN_GRANTING_STATUSES.has(status)) {
    return buildPaidPlan(subscription, status);
  }

  if (
    status === SubscriptionStatus.Canceled &&
    subscription.periodEnd &&
    new Date(subscription.periodEnd) > new Date()
  ) {
    return buildPaidPlan(subscription, status);
  }

  return buildFreePlan(subscription);
}

function buildFreePlan(subscription: Subscription | null): ResolvedPlan {
  return {
    planName: SubscriptionPlanName.Free,
    limits: PLAN_LIMITS[SubscriptionPlanName.Free],
    status: (subscription?.status ?? null) as SubscriptionStatus | null,
    subscription,
    isFreePlan: true,
  };
}

function buildPaidPlan(
  subscription: Subscription,
  status: SubscriptionStatus,
): ResolvedPlan {
  const planName = isSubscriptionPlanName(subscription.plan)
    ? subscription.plan
    : SubscriptionPlanName.Free;
  const limits = PLAN_LIMITS[planName];

  return {
    planName,
    limits,
    status,
    subscription,
    isFreePlan: planName === SubscriptionPlanName.Free,
  };
}

function isSubscriptionPlanName(value: string): value is SubscriptionPlanName {
  return Object.values<string>(SubscriptionPlanName).includes(value);
}
