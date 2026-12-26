import { updateDeletedUserNameCopies } from "@/app/_domains/feedback/_services/update-deleted-user-name-copies";
import { findSignInOrganization } from "@/app/_domains/organization/_services/find-sign-in-organization";
import { getUniqueOrganizationSlug } from "@/app/_domains/organization/_services/get-unique-organization-slug";
import { inngest } from "@/server/inngest";
import { buildEvent, userEmailVerifiedEvent } from "@/server/inngest/events";
import { prisma } from "@workspace/db";
import type { BetterAuthOptions } from "better-auth";

export const databaseHooks: NonNullable<BetterAuthOptions["databaseHooks"]> = {
  user: {
    create: {
      after: async (user) => {
        await prisma.marketingPreferences.create({
          data: {
            userId: user.id,
            acceptsNewsletter: false,
            acceptsMarketing: false,
          },
        });

        const organizationSlug =
          await getUniqueOrganizationSlug("My organization");

        // Create a default organization for every new user
        await prisma.organization.create({
          data: {
            name: "My organization",
            slug: organizationSlug,
            isDefault: true,
            members: {
              create: [
                {
                  userId: user.id,
                  role: "owner",
                },
              ],
            },
          },
        });

        // A provider that vouches for the address creates the User verified, so
        // `afterEmailVerification` never runs for it.
        if (user.emailVerified) {
          try {
            await inngest.send(
              buildEvent(userEmailVerifiedEvent, { userId: user.id }),
            );
          } catch (error) {
            // The welcome email must not fail the sign-in.
            console.error("Error sending the email verified event:", error);
          }
        }
      },
    },
    update: {
      // Better Auth passes the updated user directly, not { data, oldData }
      after: async (user) => {
        console.info(`[audit] user.updated userId=${user.id}`);
      },
    },
    delete: {
      // Before the delete clears the links the kept name copies stand in for.
      before: async (user) => {
        await updateDeletedUserNameCopies({ userId: user.id });
      },
    },
  },

  session: {
    create: {
      before: async (session) => {
        try {
          const organization = await findSignInOrganization({
            userId: session.userId,
          });

          return {
            data: {
              ...session,
              activeOrganizationId: organization?.id ?? null,
            },
          };
        } catch (error) {
          console.error(
            "Error setting the active organization for user session:",
            error,
          );

          return {
            data: {
              ...session,
              activeOrganizationId: null,
            },
          };
        }
      },
      after: async (session) => {
        console.info(`[audit] session.created userId=${session.userId}`);
      },
    },
  },
};
