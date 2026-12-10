import type { Route } from "next";
import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import { formatPrice } from "@/app/(public)/_helpers/format-competitor-price";
import { type VsPoint, VsPointGrid } from "../../_features/vs-point-grid";
import { VsSection } from "../../_features/vs-section";

const { plans, otherPrices } = COMPETITOR_PRICES.gleap;

const points: VsPoint[] = [
  {
    title: "Kai, the AI agent",
    body: `Kai answers users in chat, by email and on the phone, from your help center and website, at about ${formatPrice(otherPrices.aiConversation)} per conversation from a prepaid balance. Kai Code, from ${plans.team.name}, turns a confirmed bug into a pull request. FasterFixes has no hosted agent: it hands each Feedback to the one you already run.`,
    link: { href: "/docs/mcp/setup" as Route, label: "MCP setup" },
  },
  {
    title: "Live chat, a help center, surveys and a roadmap",
    body: `Live chat and a shared inbox are on every plan, and bug reports land there as tickets. The help center, surveys, product tours and session replays start on ${plans.team.name}. FasterFixes has none of these: it collects bug reports on websites, and nothing else.`,
  },
  {
    title: "Mobile SDKs",
    body: "Gleap ships SDKs for the web, iOS and Android, with React Native, Flutter and Capacitor wrappers, so one tool covers the website and the app. FasterFixes is web only: a script tag, plus packages for React, Vue, Angular and Svelte.",
    link: {
      href: "/docs/widget/overview" as Route,
      label: "Widget setup guide",
    },
  },
];

export function GleapPlatformSection() {
  return (
    <VsSection
      eyebrow="Gleap today"
      title="What is Gleap?"
      intro="Gleap started as a bug reporting widget and now sells itself as an AI customer support platform that sits inside web and mobile apps. Bug reports carry a marked screenshot, console and network logs and device data, and arrive as one channel of a support inbox. It is cloud only, hosted in the EU or the US."
      tone="muted"
    >
      <VsPointGrid points={points} columns={1} />
    </VsSection>
  );
}
