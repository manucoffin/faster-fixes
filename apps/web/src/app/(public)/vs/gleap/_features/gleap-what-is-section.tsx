import type { Route } from "next";
import Link from "next/link";
import { ReportFlowIllustration } from "../../_components/illustrations/report-flow-illustration";
import { type VsPoint, VsPointGrid } from "../../_features/vs-point-grid";
import { VsSection } from "../../_features/vs-section";

const points: VsPoint[] = [
  {
    title: "One widget, any stack",
    body: (
      <>
        A script tag on any site, or a package for React, Vue, Angular and
        Svelte. A{" "}
        <Link href={"/features/website-annotation" as Route}>
          website annotation tool
        </Link>{" "}
        clients use without an account or an extension.
      </>
    ),
    link: {
      href: "/docs/widget/overview" as Route,
      label: "Widget setup guide",
    },
  },
  {
    title: "Context captured, not typed",
    body: "Every Feedback carries a screenshot, a replay of the last minute, the URL and DOM selector, browser, viewport, console logs, network requests and, on React sites, the component tree.",
    link: {
      href: "/features/actionable-bug-reports" as Route,
      label: "What a report contains",
    },
  },
  {
    title: "Two-way sync with your issue tracker",
    body: "Each report becomes a GitHub, Linear, Jira or Trello issue, and closing one side resolves the other.",
    link: {
      href: "/docs/integrations/github" as Route,
      label: "Integrations",
    },
  },
  {
    title: "MCP server for AI coding agents",
    body: "Claude Code, Cursor and Codex read a Feedback, find the code, propose the fix and set the Status.",
    link: { href: "/docs/mcp/setup" as Route, label: "MCP setup" },
  },
];

export function GleapWhatIsSection() {
  return (
    <VsSection
      eyebrow="The open-source alternative"
      title="What is FasterFixes?"
      intro="FasterFixes is an open-source feedback widget for agencies and developers fixing client sites. A client clicks what looks wrong and writes one sentence, with no account. The report reaches your tracker and your coding agent with the context needed to fix it. There is no live chat, help center or hosted support agent to pay for."
    >
      <ReportFlowIllustration />
      {/* Points follow the diagram from left to right. */}
      <VsPointGrid points={points} className="mt-16" />
    </VsSection>
  );
}
