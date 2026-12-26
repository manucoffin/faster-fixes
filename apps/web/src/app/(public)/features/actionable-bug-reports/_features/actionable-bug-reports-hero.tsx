import { FeatureHero } from "../../_components/feature-hero";
import { CommentUnfoldsReportAnimation } from "../_components/illustrations/comment-unfolds-report-animation";

export function ActionableBugReportsHero() {
  return (
    <FeatureHero
      breadcrumbLabel="Actionable bug reports"
      title="Website bug reporting tool: no more decoding client feedback"
    >
      <CommentUnfoldsReportAnimation />
    </FeatureHero>
  );
}
