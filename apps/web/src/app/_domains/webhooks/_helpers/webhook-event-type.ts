import { z } from "zod";

// The catalogue of Webhook event types (CONTEXT.md). An endpoint chooses its
// types from it explicitly: there is no "all" value, so a type added here
// later never reaches an existing endpoint (ADR-0030). The database column is
// a free-form string array, so this enum is the only runtime validator.
export const WebhookEventTypeEnum = z.enum([
  "feedback.created",
  "feedback.status_changed",
]);
