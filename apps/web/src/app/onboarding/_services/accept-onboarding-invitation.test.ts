import { BadRequestError } from "@/server/errors/domain-errors";
import { APIError } from "better-auth/api";
import { describe, expect, it, vi } from "vitest";
import { acceptOnboardingInvitation } from "./accept-onboarding-invitation";

const headers = new Headers();

function deps() {
  return {
    acceptInvitation: vi.fn().mockResolvedValue({
      invitation: { organizationId: "org_team" },
    }),
    completeOnboarding: vi.fn().mockResolvedValue({ success: true }),
  };
}

describe("acceptOnboardingInvitation", () => {
  it("joins the Organization, then completes onboarding", async () => {
    const d = deps();

    const result = await acceptOnboardingInvitation(
      { invitationId: "inv_1", userId: "user_1", headers },
      d,
    );

    expect(d.acceptInvitation).toHaveBeenCalledWith({
      body: { invitationId: "inv_1" },
      headers,
    });
    expect(d.completeOnboarding).toHaveBeenCalledWith({ userId: "user_1" });
    expect(result).toEqual({ organizationId: "org_team" });
  });

  it("reports an expired or foreign invitation and leaves onboarding open", async () => {
    const d = deps();
    d.acceptInvitation.mockRejectedValue(
      new APIError("BAD_REQUEST", { message: "Invitation not found" }),
    );

    await expect(
      acceptOnboardingInvitation(
        { invitationId: "inv_1", userId: "user_1", headers },
        d,
      ),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(d.completeOnboarding).not.toHaveBeenCalled();
  });

  it("lets an outage through unchanged", async () => {
    const d = deps();
    const outage = new Error("database down");
    d.acceptInvitation.mockRejectedValue(outage);

    await expect(
      acceptOnboardingInvitation(
        { invitationId: "inv_1", userId: "user_1", headers },
        d,
      ),
    ).rejects.toBe(outage);
    expect(d.completeOnboarding).not.toHaveBeenCalled();
  });
});
