import {
  PLAN_LIMITS,
  PLAN_PRICES,
  SubscriptionPlanName,
} from "@/app/_domains/subscription";
import { cn } from "@workspace/ui/lib/utils";
import { VsActions } from "./vs-actions";

export type VsPricingCard = {
  vendor: string;
  plan: string;
  price: string;
  suffix?: string;
  note: string;
  highlight?: boolean;
};

const proPlan = PLAN_LIMITS[SubscriptionPlanName.Pro];
const proPrice = PLAN_PRICES[SubscriptionPlanName.Pro];
const agencyPrice = PLAN_PRICES[SubscriptionPlanName.Agency];

export const SELF_HOSTED_PRICING_CARD: VsPricingCard = {
  vendor: "FasterFixes · Self-hosted",
  plan: "Open source under AGPL-3.0",
  price: "$0",
  suffix: "/ month, forever",
  note: "Clone the repo, deploy on infrastructure you already pay for, and you owe us nothing. Same product as the hosted version.",
  highlight: true,
};

export const HOSTED_PRICING_CARD: VsPricingCard = {
  vendor: "FasterFixes · Hosted",
  plan: `Pro plan, up to ${proPlan.seats} members`,
  price: `$${proPrice}`,
  suffix: "/ month",
  note: `Flat rate. Agency tier unlocks unlimited members at $${agencyPrice}/month. No per-seat charges as your team grows.`,
};

type VsPricingCardsProps = {
  cards: VsPricingCard[];
};

export function VsPricingCards({ cards }: VsPricingCardsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
      {cards.map((card) => (
        <div
          key={card.vendor}
          className={cn(
            "flex flex-col rounded-2xl border bg-background p-6 md:p-7",
            card.highlight && "border-foreground/40",
          )}
        >
          <p className="text-sm font-medium">{card.vendor}</p>
          <p className="mt-1 text-sm text-muted-foreground">{card.plan}</p>
          <div className="mt-6 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tracking-tight tabular-nums">
              {card.price}
            </span>
            {card.suffix && (
              <span className="text-sm text-muted-foreground">
                {card.suffix}
              </span>
            )}
          </div>
          <p className="mt-6 border-t pt-5 text-sm leading-relaxed text-pretty text-muted-foreground">
            {card.note}
          </p>
        </div>
      ))}
    </div>
  );
}

// The cards, then the actions and the price disclaimer that close a pricing section.
export function VsPricingSummary({ cards }: VsPricingCardsProps) {
  return (
    <>
      <div className="mt-12 md:mt-16">
        <VsPricingCards cards={cards} />
      </div>

      <div className="mt-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <VsActions
          signupLabel="Start hosted, free"
          githubLabel="Self-host from GitHub"
        />
        <p className="text-sm text-muted-foreground">
          Prices reflect each vendor&apos;s public pricing page at time of
          writing.
        </p>
      </div>
    </>
  );
}
