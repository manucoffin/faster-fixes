import type {
  PLAN_LIMITS,
  SubscriptionPlanName,
} from "../_helpers/subscription-plans";

export type PlanLimits = (typeof PLAN_LIMITS)[SubscriptionPlanName];

// Byte-valued limits are compared against a sum of sizes by the video quota
// and Attachment storage checks, never counted, so they are kept out of the
// countable resources.
type ByteLimit = "videoFileSize" | "videoStorage" | "attachmentStorage";

// The narrated Recording count is a total on one Plan and a monthly window on
// the others, so only the narrated Recording allowance reads these two.
type NarratedRecordingLimit =
  | "narratedRecordings"
  | "narratedRecordingMaxDurationSeconds";

// A ceiling per Project, which the Organization-wide counts cannot check.
type PerProjectLimit = "openOriginsPerProject";

export type LimitableResource = Exclude<
  {
    [K in keyof PlanLimits]: PlanLimits[K] extends number ? K : never;
  }[keyof PlanLimits],
  ByteLimit | NarratedRecordingLimit | PerProjectLimit
>;

export type FeatureGate = {
  [K in keyof PlanLimits]: PlanLimits[K] extends boolean ? K : never;
}[keyof PlanLimits];
