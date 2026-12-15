import { updateDeletedUserNameCopies } from "@/app/_domains/feedback/_services/update-deleted-user-name-copies";
import { findSignInOrganization } from "@/app/_domains/organization/_services/find-sign-in-organization";
import { getUniqueOrganizationSlug } from "@/app/_domains/organization/_services/get-unique-organization-slug";
import { prisma } from "@workspace/db";
import type { BetterAuthOptions } from "better-auth";

export const databaseHooks: NonNullable<BetterAuthOptions["databaseHooks"]> = {
  user: {
    create: {
      after: async (user) => {
        // Create marketing preferences record
        await prisma.marketingPreferences.create({
          data: {
            userId: user.id,
            acceptsNewsletter: false,
            acceptsMarketing: false,
          },
        });

        // Generate a unique slug for the default organization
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

          // Return the modified session with activeOrganizationId set
          // This directly modifies the session before database persistence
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

          // Return session without active organization on error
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
