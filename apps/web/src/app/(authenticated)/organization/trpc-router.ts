import { createLabel } from "@/app/_domains/feedback/_services/create-label";
import { CreateLabelSchema } from "@/app/_domains/feedback/_services/create-label.schema";
import { deleteLabel } from "@/app/_domains/feedback/_services/delete-label";
import { DeleteLabelSchema } from "@/app/_domains/feedback/_services/delete-label.schema";
import { listLabels } from "@/app/_domains/feedback/_services/list-labels";
import { ListLabelsSchema } from "@/app/_domains/feedback/_services/list-labels.schema";
import { updateLabel } from "@/app/_domains/feedback/_services/update-label";
import { UpdateLabelSchema } from "@/app/_domains/feedback/_services/update-label.schema";
import { getOrganizationSubscription } from "@/app/_domains/subscription/_services/get-organization-subscription";
import { enforceLimit } from "@/server/trpc/middlewares/enforce-limit";
import { protectedProcedure, router } from "@/server/trpc/trpc";
import { headers } from "next/headers";
import { createInvitation } from "./_services/create-invitation";
import { CreateInvitationSchema } from "./_services/create-invitation.schema";
import { deleteInvitation } from "./_services/delete-invitation";
import { DeleteInvitationSchema } from "./_services/delete-invitation.schema";
import { deleteMember } from "./_services/delete-member";
import { DeleteMemberSchema } from "./_services/delete-member.schema";
import { getAttachmentStorageUsage } from "./_services/get-attachment-storage-usage";
import { GetAttachmentStorageUsageSchema } from "./_services/get-attachment-storage-usage.schema";
import { getEmailCeilingBanner } from "./_services/get-email-ceiling-banner";
import { GetEmailCeilingBannerSchema } from "./_services/get-email-ceiling-banner.schema";
import { getEmailCeilings } from "./_services/get-email-ceilings";
import { GetEmailCeilingsSchema } from "./_services/get-email-ceilings.schema";
import { getNotificationPreferences } from "./_services/get-notification-preferences";
import { GetNotificationPreferencesSchema } from "./_services/get-notification-preferences.schema";
import { getOrganizationDetails } from "./_services/get-organization-details";
import { GetOrganizationDetailsSchema } from "./_services/get-organization-details.schema";
import { leaveOrganization } from "./_services/leave-organization";
import { LeaveOrganizationSchema } from "./_services/leave-organization.schema";
import { listInvitations } from "./_services/list-invitations";
import { ListInvitationsSchema } from "./_services/list-invitations.schema";
import { updateMemberRole } from "./_services/update-member-role";
import { UpdateMemberRoleSchema } from "./_services/update-member-role.schema";
import { updateNotificationPreferences } from "./_services/update-notification-preferences";
import { UpdateNotificationPreferencesSchema } from "./_services/update-notification-preferences.schema";
import { updateOrganization } from "./_services/update-organization";
import { updateOrganizationLogo } from "./_services/update-organization-logo";
import { UpdateOrganizationLogoSchema } from "./_services/update-organization-logo.schema";
import { UpdateOrganizationSchema } from "./_services/update-organization.schema";
import { createBillingPortal } from "./billing/_services/create-billing-portal";
import { getSubscriptionStatus } from "./billing/_services/get-subscription-status";
import { listPastInvoices } from "./billing/_services/list-past-invoices";
import { acceptInvitation } from "./invitations/_services/accept-invitation";
import { AcceptInvitationSchema } from "./invitations/_services/accept-invitation.schema";
import { listReceivedInvitations } from "./invitations/_services/list-received-invitations";
import { rejectInvitation } from "./invitations/_services/reject-invitation";
import { RejectInvitationSchema } from "./invitations/_services/reject-invitation.schema";

// Membership and role are facts about a loaded Organization, so every denial of
// this scope lives in the service that loads it, not in a procedure.
export const organizationRouter = router({
  get: protectedProcedure
    .input(GetOrganizationDetailsSchema)
    .query(({ input, ctx }) =>
      getOrganizationDetails({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  getEmailCeilings: protectedProcedure
    .input(GetEmailCeilingsSchema)
    .query(({ input, ctx }) =>
      getEmailCeilings({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  getAttachmentStorageUsage: protectedProcedure
    .input(GetAttachmentStorageUsageSchema)
    .query(({ input, ctx }) =>
      getAttachmentStorageUsage({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  getEmailCeilingBanner: protectedProcedure
    .input(GetEmailCeilingBannerSchema)
    .query(({ input, ctx }) =>
      getEmailCeilingBanner({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  getNotificationPreferences: protectedProcedure
    .input(GetNotificationPreferencesSchema)
    .query(({ input, ctx }) =>
      getNotificationPreferences({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  updateNotificationPreferences: protectedProcedure
    .input(UpdateNotificationPreferencesSchema)
    .mutation(({ input, ctx }) =>
      updateNotificationPreferences({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
        emailOnReviewerReply: input.emailOnReviewerReply,
      }),
    ),
  update: protectedProcedure
    .input(UpdateOrganizationSchema)
    .mutation(({ input, ctx }) =>
      updateOrganization({
        organizationId: input.organizationId,
        name: input.name,
        userId: ctx.session.user.id,
      }),
    ),
  updateLogo: protectedProcedure
    .input(UpdateOrganizationLogoSchema)
    .mutation(({ input, ctx }) =>
      updateOrganizationLogo({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  leave: protectedProcedure
    .input(LeaveOrganizationSchema)
    .mutation(({ input, ctx }) =>
      leaveOrganization({
        organizationId: input.organizationId,
        userId: ctx.session.user.id,
      }),
    ),
  invitation: router({
    // The seat limit is a plan fact the context answers, so it stays on the
    // procedure, which invites into the Organization the limit was checked on.
    create: protectedProcedure
      .use(enforceLimit("seats"))
      .input(CreateInvitationSchema)
      .mutation(async ({ input, ctx }) =>
        createInvitation({
          organizationId: ctx.organizationId,
          email: input.email,
          role: input.role,
          userId: ctx.session.user.id,
          headers: await headers(),
        }),
      ),
    list: protectedProcedure
      .input(ListInvitationsSchema)
      .query(({ input, ctx }) =>
        listInvitations({
          organizationId: input.organizationId,
          userId: ctx.session.user.id,
        }),
      ),
    listReceived: protectedProcedure.query(({ ctx }) =>
      listReceivedInvitations({ email: ctx.session.user.email }),
    ),
    accept: protectedProcedure
      .input(AcceptInvitationSchema)
      .mutation(async ({ input }) =>
        acceptInvitation({
          invitationId: input.invitationId,
          headers: await headers(),
        }),
      ),
    reject: protectedProcedure
      .input(RejectInvitationSchema)
      .mutation(async ({ input }) =>
        rejectInvitation({
          invitationId: input.invitationId,
          headers: await headers(),
        }),
      ),
    delete: protectedProcedure
      .input(DeleteInvitationSchema)
      .mutation(({ input, ctx }) =>
        deleteInvitation({
          invitationId: input.invitationId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  // The Organization's one list of Labels, shared by its Projects. The limit
  // of 100 is a rule of the service on every Plan, not a plan fact.
  label: router({
    list: protectedProcedure
      .input(ListLabelsSchema)
      .query(({ input, ctx }) =>
        listLabels({ ...input, userId: ctx.session.user.id }),
      ),
    create: protectedProcedure
      .input(CreateLabelSchema)
      .mutation(({ input, ctx }) =>
        createLabel({ ...input, userId: ctx.session.user.id }),
      ),
    update: protectedProcedure
      .input(UpdateLabelSchema)
      .mutation(({ input, ctx }) =>
        updateLabel({ ...input, userId: ctx.session.user.id }),
      ),
    delete: protectedProcedure
      .input(DeleteLabelSchema)
      .mutation(({ input, ctx }) =>
        deleteLabel({ ...input, userId: ctx.session.user.id }),
      ),
  }),
  member: router({
    updateRole: protectedProcedure
      .input(UpdateMemberRoleSchema)
      .mutation(({ input, ctx }) =>
        updateMemberRole({
          memberId: input.memberId,
          role: input.role,
          userId: ctx.session.user.id,
        }),
      ),
    delete: protectedProcedure
      .input(DeleteMemberSchema)
      .mutation(({ input, ctx }) =>
        deleteMember({
          memberId: input.memberId,
          userId: ctx.session.user.id,
        }),
      ),
  }),
  billing: router({
    subscription: router({
      // The Organization's Subscription is read from the Subscription domain:
      // the billing segment displays it, it does not own it.
      get: protectedProcedure.query(async () =>
        getOrganizationSubscription({ headers: await headers() }),
      ),
      getStatus: protectedProcedure.query(async () =>
        getSubscriptionStatus({ headers: await headers() }),
      ),
    }),
    invoices: router({
      list: protectedProcedure.query(async () =>
        listPastInvoices({ headers: await headers() }),
      ),
    }),
    portal: router({
      create: protectedProcedure.mutation(async () =>
        createBillingPortal({ headers: await headers() }),
      ),
    }),
  }),
});
