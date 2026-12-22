import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";

const inngestSend = vi.fn().mockResolvedValue(undefined);
vi.mock("@/server/inngest", () => ({ inngest: { send: inngestSend } }));

const { leaveOrganization } = await import("./leave-organization");

type FakeDb = NonNullable<Parameters<typeof leaveOrganization>[1]>;

function fakeDb(membership: { id: string; role: string } | null) {
  const db = {
    member: {
      findFirst: vi.fn().mockResolvedValue(membership),
      delete: vi.fn().mockResolvedValue(membership),
    },
    oauthConsent: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    oauthRefreshToken: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
    $transaction: vi.fn(),
  };
  db.$transaction.mockImplementation((run: (tx: typeof db) => unknown) =>
    run(db),
  );
  return db as unknown as FakeDb;
}

describe("leaveOrganization", () => {
  it("reports a non-member as a not found domain error", async () => {
    await expect(
      leaveOrganization(
        { organizationId: "org_1", userId: "user_1" },
        fakeDb(null),
      ),
    ).rejects.toThrow(
      new NotFoundError("You are not a member of this organization."),
    );
  });

  it("refuses to let the owner leave", async () => {
    await expect(
      leaveOrganization(
        { organizationId: "org_1", userId: "user_1" },
        fakeDb({ id: "member_1", role: "owner" }),
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  it("removes the membership of a plain member", async () => {
    const db = fakeDb({ id: "member_1", role: "member" });

    await expect(
      leaveOrganization({ organizationId: "org_1", userId: "user_1" }, db),
    ).resolves.toEqual({ success: true });
    expect(db.member.delete).toHaveBeenCalledWith({
      where: { id: "member_1" },
    });
  });

  it("ends the Member's MCP connections in that Organization, with the membership", async () => {
    const db = fakeDb({ id: "member_1", role: "member" });

    await leaveOrganization({ organizationId: "org_1", userId: "user_1" }, db);

    const where = { userId: "user_1", referenceId: "org_1" };
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(db.oauthConsent.deleteMany).toHaveBeenCalledWith({ where });
    expect(db.oauthRefreshToken.deleteMany).toHaveBeenCalledWith({ where });
  });

  it("keeps the MCP connections of an owner who may not leave", async () => {
    const db = fakeDb({ id: "member_1", role: "owner" });

    await expect(
      leaveOrganization({ organizationId: "org_1", userId: "user_1" }, db),
    ).rejects.toThrow(ForbiddenError);
    expect(db.oauthConsent.deleteMany).not.toHaveBeenCalled();
    expect(db.oauthRefreshToken.deleteMany).not.toHaveBeenCalled();
  });

  // The database unassigns the Member's Feedback: like the Activity, no `feedback.updated`.
  it("announces no Feedback update for the Feedback the Member was assigned", async () => {
    const db = fakeDb({ id: "member_1", role: "member" });

    await leaveOrganization({ organizationId: "org_1", userId: "user_1" }, db);

    expect(inngestSend).not.toHaveBeenCalled();
  });
});
