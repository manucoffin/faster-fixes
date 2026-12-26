import { vi } from "vitest";

export type TrelloLinkState = {
  project?: { organizationId: string } | null;
  membership?: { id: string } | null;
  installation?: { id: string; healthState: string } | null;
  subscription?: { plan: string; status: string } | null;
  link?: { id: string; boardId?: string } | null;
  create?: ReturnType<typeof vi.fn>;
  update?: ReturnType<typeof vi.fn>;
  deleteLink?: ReturnType<typeof vi.fn>;
};

/** An Organization on Pro with a connected Trello, and a Project not linked yet. */
export function fakeTrelloLinkDb<TDb>({
  project = { organizationId: "org_1" },
  membership = { id: "member_1" },
  installation = { id: "installation_1", healthState: "connected" },
  subscription = { plan: "pro", status: "active" },
  link = null,
  create = vi.fn().mockResolvedValue({ id: "link_1" }),
  update = vi.fn().mockResolvedValue({ id: "link_1" }),
  deleteLink = vi.fn().mockResolvedValue({ id: "link_1" }),
}: TrelloLinkState = {}): TDb {
  const db = {
    project: { findUnique: vi.fn().mockResolvedValue(project) },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
    trelloInstallation: {
      findUnique: vi.fn().mockResolvedValue(installation),
    },
    subscription: { findFirst: vi.fn().mockResolvedValue(subscription) },
    projectTrelloLink: {
      findUnique: vi.fn().mockResolvedValue(link),
      create,
      update,
      delete: deleteLink,
    },
  };
  return db as typeof db & TDb;
}
