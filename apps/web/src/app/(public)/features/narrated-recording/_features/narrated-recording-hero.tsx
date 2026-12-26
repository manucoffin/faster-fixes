import { FeatureHero } from "../../_components/feature-hero";
import { NarratedHeroAnimation } from "../_components/illustrations/narrated-hero-animation";

export function NarratedRecordingHero() {
  return (
    <FeatureHero
      breadcrumbLabel="Narrated recording"
      title="A screen recording bug report without the screen recording"
      docsHref="/docs/widget/narrated-recording"
    >
      <NarratedHeroAnimation />
    </FeatureHero>
  );
}
