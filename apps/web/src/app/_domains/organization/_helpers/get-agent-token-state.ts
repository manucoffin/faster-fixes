type AgentTokenStateInput = {
  revokedAt: Date | null;
  isActive: boolean;
  expiresAt: Date | null;
};

export type AgentTokenState = "active" | "expired" | "revoked";

/**
 * The state shown for an API token. Revocation wins over expiry, since it is
 * the Member's own act; an expired token stays listed and cannot be extended.
 */
export function getAgentTokenState(
  { revokedAt, isActive, expiresAt }: AgentTokenStateInput,
  now: Date,
): AgentTokenState {
  if (revokedAt || !isActive) return "revoked";
  if (expiresAt && expiresAt.getTime() <= now.getTime()) return "expired";
  return "active";
}
