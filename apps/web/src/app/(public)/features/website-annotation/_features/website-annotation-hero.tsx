import { FeatureHero } from "../../_components/feature-hero";
import { ClickCommentReportAnimation } from "../_components/illustrations/click-comment-report-animation";

export function WebsiteAnnotationHero() {
  return (
    <FeatureHero
      breadcrumbLabel="Website annotation"
      title="Website annotation tool for client reviews: click, comment, fix"
    >
      <ClickCommentReportAnimation />
    </FeatureHero>
  );
}
