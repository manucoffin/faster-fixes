import type { OAuthStateCookie } from "../../_services/oauth-state-cookie";

// Shared between the GitHub App `/setup` (sets) and `/callback` (reads,
// deletes) routes. The two MUST agree, so the config lives in one place.
export const GITHUB_OAUTH_STATE_COOKIE: OAuthStateCookie = {
  name: "github_oauth_state",
  maxAgeSeconds: 600,
};
