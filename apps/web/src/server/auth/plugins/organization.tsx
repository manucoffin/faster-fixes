import { endMemberMcpConnections } from "@/app/_domains/integration/_services/end-member-mcp-connections";
import { ORGANIZATION_ROLES } from "@/app/_domains/organization";
import { deleteOrganizationFiles } from "@/app/_domains/organization/_services/delete-organization-files";
import {
  listOrganizationFiles,
  type ListOrganizationFilesOutput,
} from "@/app/_domains/organization/_services/list-organization-files";
import { expireOrganizationTestimonialRequest } from "@/app/_domains/testimonial/_services/expire-organization-testimonial-request";
import { mailer } from "@/lib/mailer/client";
import { SENDER_EMAIL } from "@/lib/mailer/constants";
import { OrganizationInvitation } from "@/lib/mailer/templates/organization-invitation";
import { getAppUrl } from "@/utils/url/get-app-url";
import { render } from "@react-email/components";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { organization } from "better-auth/plugins";

// Widened so an invitation role outside the known set reads as `undefined`.
const ROLE_LABELS: Partial<Record<string, string>> = ORGANIZATION_ROLES;

// Better Auth hands both deletion hooks the same Organization object, which
// carries the files read before the cascade to the cleanup after it.
const filesOfDeletedOrganizations = new WeakMap<
  object,
  ListOrganizationFilesOutput
>();

export const organizationPlugin = organization({
  schema: {
    organization: {
      additionalFields: {
        isDefault: {
          type: "boolean",
          required: true,
          defaultValue: false,
        },
      },
    },
  },
  organizationHooks: {
    beforeDeleteOrganization: async ({ organization: org }) => {
      // Before, not after: the cascade keeps the Assets and stored files but
      // drops the rows that lead to them. Read first, so a failure refuses
      // the deletion with nothing changed.
      filesOfDeletedOrganizations.set(
        org,
        await listOrganizationFiles({ organizationId: org.id }),
      );
      // Before, not after: the deletion nulls the request's Organization link.
      await expireOrganizationTestimonialRequest({
        organizationId: org.id,
        now: new Date(),
      });
    },
    afterDeleteOrganization: async ({ organization: org }) => {
      const files = filesOfDeletedOrganizations.get(org);
      if (!files) return;
      try {
        await deleteOrganizationFiles(files);
      } catch (error) {
        // The Organization is gone: a failed cleanup must not fail the deletion.
        console.error(
          `Failed to free the files of deleted organization ${org.id}:`,
          error,
        );
      }
    },
    // Better Auth's own `/organization/remove-member`: the dashboard removes
    // through `deleteMember`, which ends them itself.
    afterRemoveMember: async ({ member }) => {
      await endMemberMcpConnections({
        userId: member.userId,
        organizationId: member.organizationId,
      });
    },
  },
  sendInvitationEmail: async (data) => {
    try {
      const { email, organization: org, inviter } = data;
      const normalizedEmail = email.toLowerCase().trim();
      const from = SENDER_EMAIL;
      const inviterName = inviter.user.name || inviter.user.email;
      const role = ROLE_LABELS[data.role] ?? data.role;
      const invitationLink = `${getAppUrl()}/organization/invitations`;

      const body = await render(
        <OrganizationInvitation
          organizationName={org.name}
          inviterName={inviterName}
          invitationLink={invitationLink}
          role={role}
        />,
      );

      await mailer.emails.send({
        from,
        to: normalizedEmail,
        subject: `Invitation to join ${org.name}`,
        body,
      });
    } catch (error) {
      console.error("Error sending organization invitation email:", error);
    }
  },
});

/**
 * Better Auth's own `/organization/leave` calls no Organization hook, so the
 * Member's MCP connections there are ended after it answers. The dashboard
 * leaves through `leaveOrganization`, which ends them itself.
 */
export const organizationLeavePlugin = {
  id: "organization-leave-ends-mcp-connections",
  hooks: {
    after: [
      {
        matcher: (ctx) => ctx.path === "/organization/leave",
        handler: createAuthMiddleware(async (ctx) => {
          const member = ctx.context.returned;
          if (member instanceof APIError || !isMember(member)) return;
          await endMemberMcpConnections({
            userId: member.userId,
            organizationId: member.organizationId,
          });
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;

function isMember(
  value: unknown,
): value is { userId: string; organizationId: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "userId" in value &&
    typeof value.userId === "string" &&
    "organizationId" in value &&
    typeof value.organizationId === "string"
  );
}
