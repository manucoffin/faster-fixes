import { vi } from "vitest";

export const project = { organizationId: "org_1" };
export const member = { id: "member_1" };

/** Builds the database that links a Project to a tracker, given its two tables. */
export function trackerLinkDb<TDb>(
  installationTable: keyof TDb & string,
  linkTable: keyof TDb & string,
) {
  return (
    project: { organizationId: string } | null,
    membership: { id: string } | null,
    installation: { id: string } | null = null,
    upsert = vi.fn().mockResolvedValue({ id: "link_1" }),
  ) => {
    const db = {
      project: { findUnique: vi.fn().mockResolvedValue(project) },
      member: { findFirst: vi.fn().mockResolvedValue(membership) },
      [installationTable]: {
        findFirst: vi.fn().mockResolvedValue(installation),
        findUnique: vi.fn().mockResolvedValue(installation),
      },
      [linkTable]: { upsert },
    };
    return db as typeof db & TDb;
  };
}
