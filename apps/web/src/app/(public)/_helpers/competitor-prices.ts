// The competitor prices the public pages quote, one source so the comparison
// pages, the calculators and /open-source stop contradicting each other. Each
// amount is the list price as the vendor publishes it, in the vendor's own
// currency: a converted amount is only ever shown beside it, never instead of
// it (see `format-competitor-price.ts`).

export type Currency = "USD" | "EUR";

export type Price = {
  readonly amount: number;
  readonly currency: Currency;
  // Set when the vendor publishes a range, such as a per-seat price that
  // depends on the plan.
  readonly maxAmount?: number;
};

export type CompetitorPlan = Price & {
  // Absent when the page quotes the price without naming the plan.
  readonly name?: string;
  // Per month, when the vendor publishes a lower rate for yearly billing.
  readonly billedYearlyAmount?: number;
  // `Infinity` is an unlimited plan; absent means the vendor sizes the plan
  // by something else.
  readonly seats?: number;
  readonly projects?: number;
  readonly perSeat?: true;
  // The vendor publishes this plan's price for yearly billing only, so
  // `amount` is already the per-month rate billed yearly.
  readonly billedYearlyOnly?: true;
};

export type CompetitorPricing = {
  // The day the figures were last checked against the vendor's pricing page;
  // null for figures carried over from earlier copy and not re-checked since.
  readonly verifiedOn: string | null;
  readonly plans: Readonly<Record<string, CompetitorPlan>>;
  // Published amounts that are not a plan: extra seats, usage, past prices.
  readonly otherPrices?: Readonly<Record<string, Price>>;
  // Set when the vendor states a yearly saving in months rather than a price.
  readonly yearlySavesUpToMonths?: number;
};

export const COMPETITOR_PRICES = {
  bugherd: {
    verifiedOn: "2026-12-02",
    yearlySavesUpToMonths: 2,
    plans: {
      standard: {
        name: "Standard",
        amount: 50,
        billedYearlyAmount: 42,
        currency: "USD",
        seats: 5,
      },
      studio: {
        name: "Studio",
        amount: 80,
        billedYearlyAmount: 67,
        currency: "USD",
        seats: 10,
      },
      premium: {
        name: "Premium",
        amount: 150,
        billedYearlyAmount: 125,
        currency: "USD",
        seats: 25,
      },
    },
    otherPrices: { extraSeat: { amount: 8, currency: "USD" } },
  },
  markerIo: {
    verifiedOn: "2026-12-22",
    plans: {
      starter: {
        name: "Starter",
        amount: 59,
        billedYearlyAmount: 39,
        currency: "USD",
        seats: 3,
        projects: 10,
      },
      team: {
        name: "Team",
        amount: 199,
        billedYearlyAmount: 149,
        currency: "USD",
        seats: 15,
        projects: 50,
      },
      // By application, for eligible agencies only.
      agency: {
        name: "Agency",
        amount: 129,
        billedYearlyAmount: 99,
        currency: "USD",
        seats: 15,
        projects: 50,
      },
    },
    otherPrices: {
      extraSeat: { amount: 6, maxAmount: 9, currency: "USD" },
      extraSeatBilledYearly: { amount: 4, maxAmount: 6, currency: "USD" },
    },
  },
  usersnap: {
    verifiedOn: "2026-11-19",
    plans: {
      starter: {
        name: "Starter",
        amount: 49,
        billedYearlyAmount: 39,
        currency: "EUR",
        seats: 2,
        projects: 2,
      },
      growth: {
        name: "Growth",
        amount: 129,
        billedYearlyAmount: 99,
        currency: "EUR",
        seats: Infinity,
        projects: 10,
      },
      professional: {
        name: "Professional",
        amount: 219,
        billedYearlyAmount: 179,
        currency: "EUR",
        seats: Infinity,
        projects: 20,
      },
      premium: {
        name: "Premium",
        amount: 459,
        billedYearlyAmount: 389,
        currency: "EUR",
        seats: Infinity,
        projects: 50,
      },
    },
  },
  userback: {
    verifiedOn: "2026-12-02",
    plans: {
      team: {
        name: "Team",
        amount: 49,
        billedYearlyAmount: 39,
        currency: "USD",
        seats: 5,
      },
      business: {
        name: "Business",
        amount: 119,
        billedYearlyAmount: 89,
        currency: "USD",
        seats: 15,
        projects: 25,
      },
      businessPlus: {
        name: "Business Plus",
        amount: 199,
        billedYearlyAmount: 159,
        currency: "USD",
        seats: 25,
        projects: 50,
      },
    },
    otherPrices: {
      extraSeat: { amount: 9, currency: "USD" },
      extraSeatBilledYearly: { amount: 7, currency: "USD" },
    },
  },
  atarim: {
    verifiedOn: "2026-12-02",
    plans: {
      pro: {
        name: "Pro",
        amount: 67,
        billedYearlyAmount: 53.6,
        currency: "USD",
        seats: 100,
        projects: 1000,
      },
    },
    otherPrices: {
      aiCreditsPerThousand: { amount: 6, maxAmount: 10, currency: "USD" },
    },
  },
  gleap: {
    verifiedOn: "2026-12-10",
    yearlySavesUpToMonths: 2,
    // Growth and its per-seat add-on left the price list in December 2026:
    // Team replaced Growth with unlimited seats.
    plans: {
      hobby: {
        name: "Hobby",
        amount: 35,
        billedYearlyAmount: 29,
        currency: "USD",
        seats: 1,
        projects: 1,
      },
      team: {
        name: "Team",
        amount: 179,
        billedYearlyAmount: 149,
        currency: "USD",
        seats: Infinity,
        projects: Infinity,
      },
      pro: {
        name: "Pro",
        amount: 359,
        billedYearlyAmount: 299,
        currency: "USD",
        seats: Infinity,
        projects: Infinity,
      },
      enterprise: {
        name: "Enterprise",
        amount: 1199,
        billedYearlyAmount: 999,
        currency: "USD",
        seats: Infinity,
        projects: Infinity,
      },
    },
    otherPrices: {
      aiConversation: { amount: 0.05, currency: "USD" },
      trialAiCredit: { amount: 50, currency: "USD" },
    },
  },
  ruttl: {
    verifiedOn: "2026-12-02",
    plans: {
      pro: { name: "Pro", amount: 18, currency: "USD", perSeat: true },
    },
  },
  markupIo: {
    verifiedOn: "2026-12-02",
    plans: {
      pro: { name: "Pro", amount: 79, currency: "USD" },
      business: { name: "Business", amount: 499, currency: "USD" },
    },
    // Pro before the January 2025 price rise: carried over from earlier copy,
    // not on the vendor's site any more, so it is the one figure not re-checked.
    otherPrices: {
      proBefore2025: { amount: 29, currency: "USD" },
      // Each MarkUp over the plan allowance, sold in batches of 10.
      extraMarkUp: { amount: 4, currency: "USD" },
    },
  },
  feedbucket: {
    verifiedOn: "2026-12-02",
    plans: {
      pro: { name: "Pro", amount: 49, currency: "USD", seats: 2 },
      business: { name: "Business", amount: 89, currency: "USD", seats: 25 },
    },
  },
  pastel: {
    verifiedOn: "2026-12-02",
    plans: {
      free: { name: "Free", amount: 0, currency: "USD", seats: 1 },
      pro: {
        name: "Pro",
        amount: 35,
        billedYearlyAmount: 29,
        currency: "USD",
        seats: 2,
      },
      team: {
        name: "Team",
        amount: 119,
        billedYearlyAmount: 99,
        currency: "USD",
        seats: 5,
      },
    },
    otherPrices: { extraSeat: { amount: 24, currency: "USD" } },
  },
  jam: {
    verifiedOn: "2026-12-10",
    plans: {
      free: { name: "Free", amount: 0, currency: "USD" },
      team: {
        name: "Team",
        amount: 14,
        currency: "USD",
        perSeat: true,
        billedYearlyOnly: true,
      },
    },
  },
  intercom: {
    verifiedOn: "2026-12-10",
    plans: {
      essential: {
        name: "Essential",
        amount: 29,
        currency: "USD",
        perSeat: true,
        billedYearlyOnly: true,
      },
      advanced: {
        name: "Advanced",
        amount: 85,
        currency: "USD",
        perSeat: true,
        billedYearlyOnly: true,
      },
    },
    otherPrices: {
      // Essential for new customers, shown beside the list price.
      essentialNewCustomer: { amount: 19, currency: "USD" },
      finPerOutcome: { amount: 0.99, currency: "USD" },
    },
  },
} as const satisfies Readonly<Record<string, CompetitorPricing>>;

// A fixed, dated rate rather than a live one: the pages are static and every
// converted figure must stay checkable against its source.
export const EXCHANGE_RATE = {
  from: "EUR",
  to: "USD",
  rate: 1.0968,
  date: "2026-11-18",
  source: "ECB euro foreign exchange reference rate",
  sourceUrl:
    "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html",
} as const;
