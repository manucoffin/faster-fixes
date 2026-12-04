/**
 * Which Projects a Webhook endpoint covers. `none` is a chosen list every
 * Project of which was deleted: it receives nothing, and never falls back to
 * every Project (ADR-0030).
 */
export type WebhookEndpointCoverage =
  | { kind: "all" }
  | { kind: "projects"; projects: { id: string; name: string }[] }
  | { kind: "none" };
