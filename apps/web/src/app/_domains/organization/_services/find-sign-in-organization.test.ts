import { describe, expect, it, vi } from "vitest";
import { findSignInOrganization } from "./find-sign-in-organization";

type FakeDb = NonNullable<Parameters<typeof findSignInOrganization>[1]>;

// Memberships in the order the User joined, their own Organization first.
function fakeDb(organizations: { id: string; projects: number }[]) {
  return {
    member: {
      findMany: vi.fn().mockResolvedValue(
        organizations.map(({ id, projects }) => ({
          organization: { id, _count: { projects } },
        })),
      ),
    },
  } as unknown as FakeDb;
}

describe("findSignInOrganization", () => {
  it("opens the User's own Organization when it has a Project", async () => {
    const db = fakeDb([
      { id: "org_own", projects: 1 },
      { id: "org_team", projects: 3 },
    ]);

    expect(await findSignInOrganization({ userId: "user_1" }, db)).toEqual({
      id: "org_own",
    });
  });

  it("opens the joined Organization of an invitee whose own has no Project", async () => {
    const db = fakeDb([
      { id: "org_own", projects: 0 },
      { id: "org_team", projects: 3 },
    ]);

    expect(await findSignInOrganization({ userId: "user_1" }, db)).toEqual({
      id: "org_team",
    });
  });

  it("falls back to the first Organization when none has a Project", async () => {
    const db = fakeDb([
      { id: "org_own", projects: 0 },
      { id: "org_team", projects: 0 },
    ]);

    expect(await findSignInOrganization({ userId: "user_1" }, db)).toEqual({
      id: "org_own",
    });
  });

  it("finds nothing for a User without an Organization", async () => {
    expect(
      await findSignInOrganization({ userId: "user_1" }, fakeDb([])),
    ).toBeNull();
  });

  it("reads the User's memberships in the order they joined", async () => {
    const db = fakeDb([]);

    await findSignInOrganization({ userId: "user_1" }, db);

    expect(db.member.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: "user_1" },
        orderBy: { createdAt: "asc" },
      }),
    );
  });
});
