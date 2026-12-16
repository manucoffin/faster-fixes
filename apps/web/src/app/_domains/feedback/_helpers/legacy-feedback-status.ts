import { z } from "zod";

import type { LegacyFeedbackStatus } from "../_types/legacy-feedback-status";

/**
 * The Status words published before Archived was stored as `archived`. Four
 * edges keep them, each translating with the two functions below: API v1, the
 * Widget routes, Webhook Payload version 1 and the answer of the MCP tool
 * `update_feedback_status`.
 */
export const LegacyFeedbackStatusEnum = z.enum([
  "new",
  "in_progress",
  "resolved",
  "closed",
]);

export function toLegacyFeedbackStatus(status: string) {
  return status === "archived" ? "closed" : status;
}

export function fromLegacyFeedbackStatus(status: LegacyFeedbackStatus) {
  return status === "closed" ? "archived" : status;
}
