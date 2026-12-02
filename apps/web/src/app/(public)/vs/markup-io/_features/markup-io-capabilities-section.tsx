import type { Route } from "next";
import Link from "next/link";
import { ReportFlowIllustration } from "../../_components/illustrations/report-flow-illustration";
import { type VsPoint, VsPointGrid } from "../../_features/vs-point-grid";
import { VsSection } from "../../_features/vs-section";

const points: VsPoint[] = [
  {
    title: "Screenshot + annotated coordinates",
    body: (
      <>
        Clients leave an{" "}
        <Link href={"/features/website-annotation" as Route}>
          annotation on any page
        </Link>{" "}
        of the live site, and every report ships with a screenshot of the page
        exactly as they saw it, plus the annotated coordinates and visible
        viewport. The same baseline Markup.io captures, included on every plan,
        including self-hosted.
      </>
    ),
  },
  {
    title: "CSS selector + React component path",
    body: "FasterFixes captures the DOM selector at the click point, plus the React component name and props on React sites. Developers receive a report that maps to the codebase, not a pixel coordinate. Markup.io stops at coordinates and a screenshot.",
  },
  {
    title: "Browser, OS, viewport context",
    body: "Every report includes the browser version, operating system, viewport dimensions, device pixel ratio, and console errors captured at submit time. No follow-up questions needed before a developer can reproduce.",
  },
  {
    title: "Structured output to GitHub, Linear, Jira, or MCP",
    body: "Each feedback item is a structured task. Sync to GitHub, Linear, or Jira Cloud with workflow-state-aware two-way updates, or expose it to Claude Code, Cursor, and Codex via the built-in MCP server. Markup.io has no native tracker sync and relies on Zapier.",
  },
];

export function MarkupIoCapabilitiesSection() {
  return (
    <VsSection title="Feedback developers can actually act on">
      <ReportFlowIllustration />
      {/* Points follow the diagram from left to right. */}
      <VsPointGrid points={points} className="mt-16" />
    </VsSection>
  );
}
