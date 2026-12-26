import { auth } from "@/server/auth";
import { isCloud } from "@/utils/environment/env";
import { prisma } from "@workspace/db";
import { SubscriptionStatus } from "../_helpers/subscription-plans";

export async function getOrganizationSubscription({
  headers,
}: {
  headers: Headers;
}) {
  if (!isCloud()) return null;

  const activeOrganization = await auth.api.getFullOrganization({ headers });

  if (!activeOrganization) return null;

  try {
    const subscriptions = await auth.api.listActiveSubscriptions({
      query: {
        referenceId: activeOrganization.id,
      },
      headers,
    });

    // The Organization's Subscription is the one Stripe reports as active or
    // trialing, or failing that a past due one; any other status reads as no
    // Subscription.
    const activeSubscription = subscriptions.find(
      (sub) =>
        sub.status === SubscriptionStatus.Active ||
        sub.status === SubscriptionStatus.Trialing,
    );

    if (activeSubscription) return activeSubscription;
  } catch (error) {
    console.error(error);
    return null;
  }

  return findPastDueSubscription(activeOrganization.id);
}

// Better Auth lists active and trialing Subscriptions only, while a past due
// one keeps its Plan. The latest row is the one Plan resolution reads, so an
// older past due row never stands in for it.
async function findPastDueSubscription(organizationId: string) {
  const latest = await prisma.subscription.findFirst({
    where: { referenceId: organizationId },
    orderBy: { createdAt: "desc" },
    select: {
      plan: true,
      status: true,
      stripeSubscriptionId: true,
      periodStart: true,
      periodEnd: true,
      trialEnd: true,
      cancelAtPeriodEnd: true,
    },
  });

  if (latest?.status !== SubscriptionStatus.PastDue) return null;

  return {
    plan: latest.plan,
    status: SubscriptionStatus.PastDue,
    stripeSubscriptionId: latest.stripeSubscriptionId ?? undefined,
    periodStart: latest.periodStart ?? undefined,
    periodEnd: latest.periodEnd ?? undefined,
    trialEnd: latest.trialEnd ?? undefined,
    cancelAtPeriodEnd: latest.cancelAtPeriodEnd ?? undefined,
  };
}

export type GetOrganizationSubscriptionOutput = Awaited<
  ReturnType<typeof getOrganizationSubscription>
>;
