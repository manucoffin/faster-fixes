import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";
import { FeaturesCta } from "../../_features/features-cta";

const freePlan = PLAN_LIMITS[SubscriptionPlanName.Free];

export function NarratedRecordingCta() {
  return (
    <FeaturesCta
      title="Start collecting narrated bug reports"
      link={{ label: "Read the docs", href: "/docs/widget/narrated-recording" }}
    >
      Install the widget with one package or one script tag, then send your
      client a review link. The Free plan includes {freePlan.narratedRecordings}{" "}
      narrated Recordings with their transcripts and has no time limit.
    </FeaturesCta>
  );
}
