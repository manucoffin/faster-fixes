import { VsSection } from "../../_features/vs-section";
import { type VsStep, VsSteps } from "../../_features/vs-steps";

export const migrationSteps: VsStep[] = [
  {
    label: "Export your Usersnap feedback",
    body: "Keep a local copy of the open items before you cancel. Usersnap's REST API is on Premium and Enterprise only, and survey responses do not carry over.",
  },
  {
    label: "Deploy FasterFixes",
    body: "Sign up for the hosted version, or self-host it on Next.js, Postgres, Inngest and R2/S3.",
  },
  {
    label: "Swap the widget",
    body: "Replace the Usersnap snippet with the FasterFixes script tag, or install the React, Vue, Angular or Svelte package. Reviewers need no account and no extension.",
  },
  {
    label: "Import open feedback with your agent",
    body: "Connect @fasterfixes/mcp and hand your coding agent the CSV or JSON export. Its create_feedbacks tool imports up to 100 items per call, without opening tracker issues.",
  },
];

export function UsersnapMigrationSection() {
  return (
    <VsSection
      eyebrow="Migration"
      title="Switching from Usersnap"
      intro="There is no one-click import. Export what Usersnap holds, swap the widget, and let your coding agent import the open items."
      tone="muted"
    >
      <VsSteps steps={migrationSteps} />
    </VsSection>
  );
}
