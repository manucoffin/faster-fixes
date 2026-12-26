import { vi } from "vitest";

/** The caller's membership and the token a write on an API token looks up. */
export function fakeAgentTokenDb<TDb>(
  membership: { id: string } | null,
  token: { id: string } | null,
) {
  const db = {
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    agentToken: {
      findFirst: vi.fn().mockResolvedValue(token),
      update: vi.fn().mockResolvedValue(token),
      delete: vi.fn().mockResolvedValue(token),
    },
  };
  return db as typeof db & TDb;
}
