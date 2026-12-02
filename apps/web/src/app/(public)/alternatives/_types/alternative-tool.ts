import type { Route } from "next";

// One tool reviewed on a "<competitor> alternatives" page. `id` is the anchor
// the comparison table and the picker link to.
export type AlternativeTool = {
  id: string;
  name: string;
  tag: string;
  bestFor: string;
  startingPrice: string;
  freePlan: { type: "yes" | "no"; note?: string };
  trial: string;
  selfHosted: boolean;
  // Where this tool beats the competitor the page is about.
  edge: string;
  summary: string;
  pros: string[];
  cons: string[];
  // Honest counterweight: when staying on the competitor is the better call.
  competitorStillWins: string;
  verdict: string;
  // Our deeper head-to-head page, when one exists.
  vsLink?: { href: Route; label: string };
  highlight?: boolean;
};

export type AlternativePick = {
  need: string;
  toolId: string;
  reason: string;
};
