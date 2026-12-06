import { protectedProcedure, router } from "@/server/trpc/trpc";
import { headers } from "next/headers";
import { acceptOnboardingInvitation } from "./_services/accept-onboarding-invitation";
import { AcceptOnboardingInvitationSchema } from "./_services/accept-onboarding-invitation.schema";
import { completeOnboarding } from "./_services/complete-onboarding";
import { createOnboardingProject } from "./_services/create-onboarding-project";
import { CreateOnboardingProjectSchema } from "./_services/create-onboarding-project.schema";
import { listOnboardingInvitations } from "./_services/list-onboarding-invitations";

export const onboardingRouter = router({
  createProject: protectedProcedure
    .input(CreateOnboardingProjectSchema)
    .mutation(({ input, ctx }) =>
      createOnboardingProject({
        userId: ctx.session.user.id,
        name: input.name,
        domain: input.domain,
      }),
    ),
  complete: protectedProcedure.mutation(({ ctx }) =>
    completeOnboarding({ userId: ctx.session.user.id }),
  ),
  listInvitations: protectedProcedure.query(({ ctx }) =>
    listOnboardingInvitations({ email: ctx.session.user.email }),
  ),
  acceptInvitation: protectedProcedure
    .input(AcceptOnboardingInvitationSchema)
    .mutation(async ({ input, ctx }) =>
      acceptOnboardingInvitation({
        invitationId: input.invitationId,
        userId: ctx.session.user.id,
        headers: await headers(),
      }),
    ),
});
