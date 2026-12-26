import { VsFitSection } from "../../_features/vs-fit-section";

const atarimFitPoints = [
  "Whitelabel: your brand replaces Atarim's on the client dashboard. FasterFixes white-labels the widget only.",
  "Client portal: clients log in or follow a guest link to their own projects. FasterFixes has no portal.",
  "WordPress: you want the dedicated plugin rather than a script tag you maintain.",
  "AI agents: six agents cover project management, design, content, SEO, accessibility and functionality inside the dashboard.",
  "Tracker breadth: Asana, ClickUp, Monday.com and Basecamp are listed connections.",
];

const fasterFixesFitPoints = [
  "Your developers fix the bugs and need the DOM selector, component tree, console and network logs behind each report.",
  "Client data stays on your infrastructure: FasterFixes self-hosts for $0, Atarim is cloud-only.",
  "You want Claude Code, Cursor or Codex to read a Feedback and propose the fix over MCP.",
  "You work in GitHub or Linear and want status to sync both ways.",
  "You want a flat bill, with no AI credits on top of the plan.",
];

export function AtarimFitSection() {
  return (
    <VsFitSection
      competitorName="Atarim"
      intro="Atarim suits agencies that run client reviews with AI agents, a branded portal and a WordPress plugin. FasterFixes suits developer teams that ship and fix client sites themselves."
      competitorPoints={atarimFitPoints}
      fasterFixesPoints={fasterFixesFitPoints}
      alternativesHref="/alternatives/atarim"
      alternativesPage="compares nine tools on price, free plan and self-hosting."
    />
  );
}
