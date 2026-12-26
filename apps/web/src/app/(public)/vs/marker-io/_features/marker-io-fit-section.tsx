import { VsFitSection } from "../../_features/vs-fit-section";

const markerIoFitPoints = [
  "Reviewers need a Chrome, Firefox or Safari extension to comment on sites you cannot add a script to.",
  "You review Figma designs, PDFs or images, not only live pages.",
  "Clients need a Guest Portal to follow their reports.",
  "Your backlog lives in Asana, ClickUp or Monday.com.",
  "You need SSO on a Business plan.",
];

const fasterFixesFitPoints = [
  "You want an open-source tool you can self-host for data control or compliance.",
  "Your team grows and you do not want to pay per seat.",
  "You want the MCP server your coding agent talks to on your own infrastructure.",
  "Your developers need the DOM selector, component path, console and network logs on every plan.",
  "You work in GitHub, Linear, Jira or Trello and want status to sync both ways.",
];

export function MarkerIoFitSection() {
  return (
    <VsFitSection
      competitorName="Marker.io"
      intro="Marker.io suits QA and project teams that collect feedback across live sites, designs and documents. FasterFixes suits developer teams that ship and fix client sites themselves."
      competitorPoints={markerIoFitPoints}
      fasterFixesPoints={fasterFixesFitPoints}
      alternativesHref="/alternatives/marker-io"
      alternativesPage="compares nine tools on price, free plan and self-hosting."
    />
  );
}
