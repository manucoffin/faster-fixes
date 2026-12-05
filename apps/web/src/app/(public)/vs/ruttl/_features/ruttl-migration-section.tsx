import { VsSection } from "../../_features/vs-section";
import { type VsStep, VsSteps } from "../../_features/vs-steps";

export const migrationSteps: VsStep[] = [
  {
    label: "Check what Ruttl exports",
    body: "Ruttl documents no bulk export, so open each project and save the comments you still need before you close the account.",
  },
  {
    label: "Deploy FasterFixes",
    body: "Sign up for the hosted version, or self-host it on Next.js, Postgres, Inngest and R2/S3.",
  },
  {
    label: "Swap the widget",
    body: "Replace the Ruttl project snippet with the FasterFixes script tag, or install @fasterfixes/react in a React app. Reviewers need no account and no extension.",
  },
  {
    label: "Import open feedback with your agent",
    body: "Connect @fasterfixes/mcp and hand your coding agent the comments. Its create_feedbacks tool imports the items with their original timestamps, without opening tracker issues.",
  },
];

export function RuttlMigrationSection() {
  return (
    <VsSection
      eyebrow="Migration"
      title="Switching from Ruttl"
      intro="There is no one-click import. Save what Ruttl gives you, swap the widget, and let your coding agent import the open items."
      tone="muted"
    >
      <VsSteps steps={migrationSteps} />
    </VsSection>
  );
}
