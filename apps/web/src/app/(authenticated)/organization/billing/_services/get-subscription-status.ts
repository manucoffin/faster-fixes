import { SubscriptionStatus } from "@/app/_domains/subscription";
import { getOrganizationSubscription } from "@/app/_domains/subscription/_services/get-organization-subscription";

export async function getSubscriptionStatus({ headers }: { headers: Headers }) {
  const subscription = await getOrganizationSubscription({ headers });

  // Only a trial, a failed payment or a subscription ending at the period end
  // has a status the banner announces; anything else resolves to null and
  // renders nothing.
  const isAnnounced =
    subscription?.status === SubscriptionStatus.Trialing ||
    subscription?.status === SubscriptionStatus.PastDue ||
    subscription?.cancelAtPeriodEnd === true;

  return isAnnounced ? subscription : null;
}

export type GetSubscriptionStatusOutput = Awaited<
  ReturnType<typeof getSubscriptionStatus>
>;
