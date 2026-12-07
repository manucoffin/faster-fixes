import { auth } from "@/server/auth";
import { BadRequestError } from "@/server/errors/domain-errors";
import { APIError } from "better-auth/api";
import type { AcceptOnboardingInvitationInput } from "./accept-onboarding-invitation.schema";
import { completeOnboarding } from "./complete-onboarding";

type AcceptInvitation = (request: {
  body: { invitationId: string };
  headers: Headers;
}) => Promise<{ invitation: { organizationId: string } } | null>;

/**
 * An invited User joins the Organization instead of creating a Project of
 * their own. Onboarding completes only once the invitation is accepted, so a
 * refused invitation leaves the regular setup open.
 */
export async function acceptOnboardingInvitation(
  {
    invitationId,
    userId,
    headers,
  }: AcceptOnboardingInvitationInput & { userId: string; headers: Headers },
  deps: {
    acceptInvitation: AcceptInvitation;
    completeOnboarding: typeof completeOnboarding;
  } = { acceptInvitation: auth.api.acceptInvitation, completeOnboarding },
) {
  let accepted: Awaited<ReturnType<AcceptInvitation>>;
  try {
    accepted = await deps.acceptInvitation({ body: { invitationId }, headers });
  } catch (error) {
    // Better Auth reports an expired, already answered or foreign invitation
    // as a 4xx APIError whose message is the copy to show.
    if (error instanceof APIError && error.statusCode < 500) {
      throw new BadRequestError(error.message);
    }
    throw error;
  }

  if (!accepted) {
    throw new BadRequestError("This invitation is no longer valid.");
  }

  await deps.completeOnboarding({ userId });

  return { organizationId: accepted.invitation.organizationId };
}

export type AcceptOnboardingInvitationOutput = Awaited<
  ReturnType<typeof acceptOnboardingInvitation>
>;
