import { VsSection } from "../../_features/vs-section";
import { type VsStep, VsSteps } from "../../_features/vs-steps";

export const migrationSteps: VsStep[] = [
  {
    label: "Export open bug reports",
    body: "Pull them out before you cancel, from the tracker Gleap already syncs to or through its API. Chat history and survey responses do not carry over.",
  },
  {
    label: "Deploy FasterFixes",
    body: "Sign up for the hosted version, or self-host it on Next.js, Postgres, Inngest and R2/S3.",
  },
  {
    label: "Swap the web SDK",
    body: "Remove the Gleap JavaScript SDK, then add the FasterFixes script tag or the React, Vue, Angular or Svelte package. Keep Gleap on native apps if you still need it there.",
  },
  {
    label: "Import open feedback with your agent",
    body: "Connect @fasterfixes/mcp and hand your coding agent the export. Its create_feedbacks tool imports up to 100 items per call, without opening tracker issues.",
  },
];

export function GleapMigrationSection() {
  return (
    <VsSection
      eyebrow="Migration"
      title="Switching from Gleap"
      intro="There is no one-click import. Export what Gleap holds, swap the web SDK, and let your coding agent import the open items."
      tone="muted"
    >
      <VsSteps steps={migrationSteps} />
    </VsSection>
  );
}
