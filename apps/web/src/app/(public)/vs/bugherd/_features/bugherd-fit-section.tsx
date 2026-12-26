import { VsFitSection } from "../../_features/vs-fit-section";

const bugherdFitPoints = [
  "Reviewers need a Chrome extension to comment on sites you cannot add a script to.",
  "Clients need their own task board to follow progress.",
  "You review Figma designs, PDFs or images, not only live pages.",
  "You want a video of the whole screen, not a replay of the page.",
  "You need SSO, custom branding, or Asana, ClickUp and Monday.com integrations.",
];

const fasterFixesFitPoints = [
  "You want an open-source tool you can self-host for data control or compliance.",
  "Your team grows and you do not want to pay per seat.",
  "You want the MCP server your coding agent talks to on your own infrastructure.",
  "Your developers need the DOM selector, component path, console and network logs on every plan.",
  "You work in GitHub, Linear, Jira or Trello and want status to sync both ways.",
];

export function BugherdFitSection() {
  return (
    <VsFitSection
      competitorName="BugHerd"
      intro="BugHerd suits QA-led teams and project managers who run client review on a kanban board. FasterFixes suits developer teams that ship and fix client sites themselves."
      competitorPoints={bugherdFitPoints}
      fasterFixesPoints={fasterFixesFitPoints}
      alternativesHref="/alternatives/bugherd"
      alternativesPage="compares eight tools on price, free plan and self-hosting."
    />
  );
}
