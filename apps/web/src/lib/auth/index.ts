import type { auth } from "@/server/auth";
import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { stripeClient } from "@better-auth/stripe/client";
import {
  adminClient,
  customSessionClient,
  inferAdditionalFields,
  lastLoginMethodClient,
  organizationClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const {
  signIn,
  signUp,
  signOut,
  useSession,
  getSession,
  updateUser,
  useListOrganizations,
  useActiveOrganization,
  subscription,
  useActiveMember,
  useActiveMemberRole,
  organization,
  getLastUsedLoginMethod,
  isLastUsedLoginMethod,
  changeEmail,
  $fetch,
} = createAuthClient({
  plugins: [
    inferAdditionalFields<typeof auth>(),
    customSessionClient<typeof auth>(),
    adminClient(),
    organizationClient(),
    lastLoginMethodClient(),
    stripeClient({
      subscription: true, // Enables subscription management
    }),
    // Attaches the signed query of an MCP connection's page to the requests
    // that resume it; a page without one sends nothing more.
    oauthProviderClient(),
  ],
});
