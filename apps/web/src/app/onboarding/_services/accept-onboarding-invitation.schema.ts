import z from "zod";

export const AcceptOnboardingInvitationSchema = z.object({
  invitationId: z.string().min(1),
});

export type AcceptOnboardingInvitationInput = z.infer<
  typeof AcceptOnboardingInvitationSchema
>;
