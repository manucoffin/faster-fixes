import { getAgentTokenState } from "./get-agent-token-state";

export const RECENT_V1_CALL_MS = 90 * 24 * 60 * 60 * 1000;

type StillCallingApiV1Input = Parameters<typeof getAgentTokenState>[0] & {
  lastV1CallAt: Date | null;
};

/**
 * The one definition of a token that "still calls v1" (ADR-0035), shared by
 * the tokens page and the reminders: neither revoked nor expired, with a v1
 * call in the last 90 days.
 */
export function isStillCallingApiV1(
  token: StillCallingApiV1Input,
  now: Date,
): boolean {
  if (!token.lastV1CallAt) return false;
  if (getAgentTokenState(token, now) !== "active") return false;
  return now.getTime() - token.lastV1CallAt.getTime() <= RECENT_V1_CALL_MS;
}
