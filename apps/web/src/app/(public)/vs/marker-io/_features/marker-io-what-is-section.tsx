import type { Route } from "next";
import Link from "next/link";
import type { VsPoint } from "../../_features/vs-point-grid";
import { VsWhatIsSection } from "../../_features/vs-what-is-section";

const trackerPoint: VsPoint = {
  title: "Two-way sync with your issue tracker",
  body: "Each report becomes a GitHub, Linear, Jira or Trello issue, and closing one side resolves the other. Jira is included, not reserved for a higher tier.",
  link: {
    href: "/docs/integrations/jira" as Route,
    label: "Jira integration",
  },
};

const agentPoint: VsPoint = {
  title: "MCP server for AI coding agents",
  body: (
    <>
      Claude Code, Cursor and Codex read the{" "}
      <Link href="/features/actionable-bug-reports">bug report</Link> with its
      selector, component path and logs, find the code and propose the fix.
    </>
  ),
  link: { href: "/docs/mcp/setup" as Route, label: "MCP setup" },
};

export function MarkerIoWhatIsSection() {
  return (
    <VsWhatIsSection trackerPoint={trackerPoint} agentPoint={agentPoint} />
  );
}
