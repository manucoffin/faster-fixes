import { projectsRouter } from "@/app/(authenticated)/(project)/trpc-router";
import { accountRouter } from "@/app/(authenticated)/account/trpc-router";
import { developersRouter } from "@/app/(authenticated)/developers/trpc-router";
import { integrationsRouter } from "@/app/(authenticated)/integrations/trpc-router";
import { organizationRouter } from "@/app/(authenticated)/organization/trpc-router";
import { createProject } from "@/app/_domains/project/_services/create-project";
import { BadRequestError } from "@/server/errors/domain-errors";
import { protectedProcedure, router } from "@/server/trpc/trpc";
import { CreateProjectSchema } from "./_services/create-project.schema";
import { sendFeedback } from "./_services/send-feedback";
import { SendFeedbackSchema } from "./_services/send-feedback.schema";

export const authenticatedRouter = router({
  account: accountRouter,
  organization: organizationRouter,
  integrations: integrationsRouter,
  developers: developersRouter,
  projects: projectsRouter,

  // The two operations the authenticated shell owns itself: the sidebar's
  // create-project dialog and the header's feedback popover.
  // The service checks the Plan's Projects ceiling itself.
  createProject: protectedProcedure
    .input(CreateProjectSchema)
    .mutation(({ input, ctx }) => {
      // The Project lands in the active Organization, never in one the client
      // names.
      const organizationId = ctx.session.session.activeOrganizationId;
      if (!organizationId) {
        throw new BadRequestError("No active organization selected.");
      }
      return createProject({
        organizationId,
        actor: { kind: "user", userId: ctx.session.user.id },
        name: input.name,
        domain: input.domain,
      });
    }),
  sendFeedback: protectedProcedure
    .input(SendFeedbackSchema)
    .mutation(({ input, ctx }) =>
      sendFeedback({
        message: input.message,
        senderName: ctx.session.user.name,
        senderEmail: ctx.session.user.email,
      }),
    ),
});
