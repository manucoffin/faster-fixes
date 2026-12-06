import { describe, expect, it, vi } from "vitest";
import { listOnboardingInvitations } from "./list-onboarding-invitations";

type FakeDb = NonNullable<Parameters<typeof listOnboardingInvitations>[1]>;

function fakeDb() {
  return {
    invitation: { findMany: vi.fn().mockResolvedValue([]) },
  } as unknown as FakeDb;
}

describe("listOnboardingInvitations", () => {
  it("lists only pending, unexpired invitations sent to the user's email, in any case", async () => {
    const db = fakeDb();
    const now = new Date("2026-12-07T10:00:00Z");

    await listOnboardingInvitations({ email: "Dev@Example.com", now }, db);

    const [args] = vi.mocked(db.invitation.findMany).mock.calls[0]! as [
      { where: Record<string, unknown> },
    ];
    expect(args.where).toEqual({
      email: { equals: "Dev@Example.com", mode: "insensitive" },
      status: "pending",
      expiresAt: { gt: now },
    });
  });
});
