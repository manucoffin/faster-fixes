import type { BetterAuthOptions } from "better-auth";

/**
 * GitHub sign-in is offered once both credentials are set. They belong to an
 * OAuth App of their own, not to the GitHub App of the integration: a token of
 * that App can act on the repositories it is installed on, and signing in only
 * needs a profile and an email address.
 */
export function readSocialProviders(env: Record<string, string | undefined>) {
  const clientId = env.GITHUB_SIGN_IN_CLIENT_ID;
  const clientSecret = env.GITHUB_SIGN_IN_CLIENT_SECRET;
  if (!clientId || !clientSecret) return {};

  return {
    github: {
      clientId,
      clientSecret,
      // `emailAndPassword.requireEmailVerification` does not cover providers.
      requireEmailVerification: true,
    },
  } satisfies NonNullable<BetterAuthOptions["socialProviders"]>;
}

export function isGitHubSignInEnabled() {
  return "github" in readSocialProviders(process.env);
}
