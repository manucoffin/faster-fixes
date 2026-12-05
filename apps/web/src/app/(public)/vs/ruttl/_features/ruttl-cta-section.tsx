import { VsActions } from "../../_features/vs-actions";
import { VsCtaSection } from "../../_features/vs-cta-section";

export function RuttlCtaSection() {
  return (
    <VsCtaSection
      title="Ready to switch from Ruttl?"
      body="Try FasterFixes free, or clone it and self-host: flat pricing, no per-user charge, and an MCP server your coding agent can read."
      actions={
        <VsActions
          signupLabel="Try FasterFixes free"
          githubLabel="View source on GitHub"
        />
      }
    />
  );
}
