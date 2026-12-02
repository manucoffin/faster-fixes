import { PLAN_LIMITS, SubscriptionPlanName } from "@/app/_domains/subscription";

const minutes = (plan: SubscriptionPlanName) =>
  PLAN_LIMITS[plan].narratedRecordingMaxDurationSeconds / 60;

export const NARRATED_RECORDING_ROW_LABEL = "Screen recording with voice";

// The FasterFixes cell of the narrated recording row, one source for every /vs/ table.
export const NARRATED_RECORDING_NOTE = `Voice over a page replay, transcribed · ${minutes(SubscriptionPlanName.Free)} to ${minutes(SubscriptionPlanName.Agency)} min by plan`;
