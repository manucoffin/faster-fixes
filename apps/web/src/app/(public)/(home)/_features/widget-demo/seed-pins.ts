import type { FeedbackItem } from "@fasterfixes/core";

const TWO_DAYS_AGO = new Date(
  Date.now() - 2 * 24 * 60 * 60 * 1000,
).toISOString();
const ONE_DAY_AGO = new Date(
  Date.now() - 1 * 24 * 60 * 60 * 1000,
).toISOString();

const HERO_DOWNLOADS_SELECTOR = '[data-demo-pin-target="hero-downloads"]';
const HERO_FEEDBACK_COUNT_SELECTOR =
  '[data-demo-pin-target="hero-feedback-count"]';

/**
 * Curated demo pins that appear on the homepage so a first-time visitor
 * can see what the widget produces without dropping their own pin first.
 *
 * `pageUrl` is overwritten at runtime by the local storage client to match
 * `window.location.href`, so seeds always show on whichever origin the
 * homepage is served from.
 */
export const SEED_PINS: FeedbackItem[] = [
  {
    id: "seed-han",
    status: "new",
    comment:
      "Do these numbers update on their own, or do we maintain them by hand?",
    pageUrl: "",
    clickX: null,
    clickY: null,
    selector: HERO_DOWNLOADS_SELECTOR,
    screenshotUrl: null,
    reviewer: { id: "seed-han", name: "H. Solo" },
    createdAt: TWO_DAYS_AGO,
    metadata: null,
  },
  {
    id: "seed-leia",
    status: "new",
    comment: "Are these real numbers? Asking for a competitor.",
    pageUrl: "",
    clickX: null,
    clickY: null,
    selector: HERO_FEEDBACK_COUNT_SELECTOR,
    screenshotUrl: null,
    reviewer: { id: "seed-leia", name: "L. Organa" },
    createdAt: ONE_DAY_AGO,
    metadata: null,
  },
];
