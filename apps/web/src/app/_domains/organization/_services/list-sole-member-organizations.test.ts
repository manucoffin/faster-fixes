import { describe, expect, it, vi } from "vitest";

import { listSoleMemberOrganizations } from "./list-sole-member-organizations";

type FakeDb = NonNullable<Parameters<typeof listSoleMemberOrganizations>[1]>;

function fakeDb({
  organizations = [] as Array<{ id: string }>,
  liveSubscriptions = [] as Array<{ referenceId: string }>,
  screenshots = {} as Record<string, string>,
} = {}) {
  return {
    organization: {
      findMany: vi.fn().mockResolvedValue(organizations),
      findUnique: vi.fn().mockResolvedValue({ logo: null }),
    },
    subscription: { findMany: vi.fn().mockResolvedValue(liveSubscriptions) },
    feedback: {
      findMany: vi.fn(
        ({ where }: { where: { project: { organizationId: string } } }) => {
          const screenshotId = screenshots[where.project.organizationId];
          return Promise.resolve(
            screenshotId
              ? [
                  {
                    screenshotId,
                    recordingId: null,
                    audioSegments: [],
                    joinedAudioId: null,
                  },
                ]
              : [],
          );
        },
      ),
    },
    video: { findMany: vi.fn().mockResolvedValue([]) },
    attachment: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as FakeDb;
}

const input = { userId: "user_1" };
const noFiles = { assetIds: [], attachmentFiles: [], logoKey: null };

describe("listSoleMemberOrganizations", () => {
  it("lists nothing for a User who is the only Member of no Organization", async () => {
    const db = fakeDb();

    await expect(listSoleMemberOrganizations(input, db)).resolves.toEqual([]);
    expect(db.subscription.findMany).not.toHaveBeenCalled();
  });

  it("reads the Organizations the User belongs to with no other Member", async () => {
    const db = fakeDb();

    await listSoleMemberOrganizations(input, db);

    expect(db.organization.findMany).toHaveBeenCalledWith({
      where: {
        members: { some: { userId: "user_1" }, every: { userId: "user_1" } },
      },
      select: { id: true },
    });
  });

  it("lists each Organization with its stored files", async () => {
    const db = fakeDb({
      organizations: [{ id: "org_1" }, { id: "org_2" }],
      screenshots: { org_1: "shot_1" },
    });

    await expect(listSoleMemberOrganizations(input, db)).resolves.toEqual([
      { id: "org_1", files: { ...noFiles, assetIds: ["shot_1"] } },
      { id: "org_2", files: noFiles },
    ]);
  });

  it("leaves out an Organization whose Subscription is still billed", async () => {
    const db = fakeDb({
      organizations: [{ id: "org_1" }, { id: "org_2" }],
      liveSubscriptions: [{ referenceId: "org_1" }],
    });

    await expect(listSoleMemberOrganizations(input, db)).resolves.toEqual([
      { id: "org_2", files: noFiles },
    ]);
    expect(db.subscription.findMany).toHaveBeenCalledWith({
      where: {
        referenceId: { in: ["org_1", "org_2"] },
        status: { notIn: ["canceled", "incomplete", "incomplete_expired"] },
      },
      select: { referenceId: true },
    });
  });
});
