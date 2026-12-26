import { SUBSCRIPTION_PLANS } from "@/server/auth/config/subscription-plans";
import { authorizeBillingReference } from "@/server/auth/subscription/authorize-billing-reference";
import { getStripeApi } from "@/server/stripe";
import { isCloud } from "@/utils/environment/env";
import { requireEnv } from "@/utils/environment/require-env";
import { stripe } from "@better-auth/stripe";
import { prisma } from "@workspace/db";

if (
  isCloud() &&
  process.env.NODE_ENV === "production" &&
  !process.env.STRIPE_WEBHOOK_SIGNING_SECRET
) {
  throw new Error("STRIPE_WEBHOOK_SIGNING_SECRET is required in production");
}

export const stripePlugin = isCloud()
  ? stripe({
      stripeClient: getStripeApi(),
      stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SIGNING_SECRET ?? "",
      createCustomerOnSignUp: true,
      organization: {
        enabled: true,
        getCustomerCreateParams: async (organization) => {
          const owner = await prisma.member.findFirst({
            where: { organizationId: organization.id, role: "owner" },
            select: {
              user: {
                select: {
                  email: true,
                },
              },
            },
          });

          return {
            email: owner?.user.email,
          };
        },
      },

      subscription: {
        enabled: true,
        onSubscriptionComplete: async ({
          subscription,
          stripeSubscription,
        }) => {
          await prisma.subscription.update({
            where: {
              id: subscription.id,
            },
            data: {
              organizationId: subscription.referenceId,
              stripeCustomerId: stripeSubscription.customer as string,
            },
          });
        },
        authorizeReference: ({ user, referenceId, action }) =>
          authorizeBillingReference({
            userId: user.id,
            organizationId: referenceId,
            action,
          }),
        plans: SUBSCRIPTION_PLANS,
        getCheckoutSessionParams: async ({ plan }) => ({
          params: {
            allow_promotion_codes: true,
            subscription_data: {
              default_tax_rates: [
                requireEnv(
                  "STRIPE_DEFAULT_TAX_RATE_ID",
                  process.env.STRIPE_DEFAULT_TAX_RATE_ID,
                ),
              ],
              ...(plan.freeTrial?.days && {
                trial_period_days: plan.freeTrial.days,
              }),
            },
          },
        }),
      },
    })
  : undefined;
