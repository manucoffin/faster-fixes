import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";

import { IntegrationConfigurationError } from "../integration-configuration-error";
import { GitHubRequestError } from "./github-request-error";

const GITHUB_OAUTH_TOKEN_URL = "https://github.com/login/oauth/access_token";

export function getGitHubOAuthRedirectUri() {
  return `${getAuthBaseUrl().replace(/\/$/, "")}/api/github/callback`;
}

/** Trades the authorization code for a token acting as the GitHub user. */
export async function exchangeGitHubOAuthCode(code: string) {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new IntegrationConfigurationError(
      "GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are not set.",
    );
  }

  const res = await fetch(GITHUB_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: getGitHubOAuthRedirectUri(),
    }).toString(),
  });

  if (!res.ok) {
    throw new GitHubRequestError(
      `GitHub token exchange failed (${res.status})`,
    );
  }

  // GitHub answers a refused code with a 200 that carries `error`, no token.
  const data = (await res.json()) as { access_token?: string; error?: string };
  if (!data.access_token) {
    throw new GitHubRequestError(
      `GitHub token exchange failed: ${data.error ?? "unknown_error"}`,
    );
  }
  return data.access_token;
}
