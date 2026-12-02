import { VsHonestTake } from "../../_features/vs-honest-take";
import { VsSection } from "../../_features/vs-section";
import { markupIoPro } from "../_helpers/markup-io-prices";

const points = [
  "Your team reviews design files, PDFs, and image proofs more than live web pages: Markup.io supports 30+ file types, FasterFixes covers live websites and videos.",
  `Developer handoff is not part of your workflow and ${markupIoPro} a month is within budget: Markup.io's design-review polish is genuinely strong.`,
  "You need SAML SSO and SOC II compliance today and cannot wait for self-hosted setup: Markup.io Enterprise ships that out of the box.",
];

export function MarkupIoHonestTakeSection() {
  return (
    <VsSection tone="muted" title="When Markup.io is still the right call">
      <VsHonestTake
        competitor={{
          lead: "If any of these describe your team, Markup.io is the better fit today.",
          items: points.map((point) => ({ key: point, content: point })),
        }}
      />
    </VsSection>
  );
}
