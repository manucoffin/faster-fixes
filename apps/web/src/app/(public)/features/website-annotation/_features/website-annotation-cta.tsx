import { FeaturesCta } from "../../_features/features-cta";

export function WebsiteAnnotationCta() {
  return (
    <FeaturesCta
      title="Start annotating your website today"
      signupLabel="Get Started Free"
      link={{ label: "View pricing", href: "/pricing" }}
    >
      Add the widget with the package for your framework, or one script tag on
      any other site, then send one review link. The Free plan includes the full
      capture, so one real page from one real client shows the difference
      between a comment and a report.
    </FeaturesCta>
  );
}
