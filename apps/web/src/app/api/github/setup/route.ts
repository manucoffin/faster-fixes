import { findInstallingMember } from "@/app/_domains/integration/_services/find-installing-member";
import { GITHUB_OAUTH_STATE_COOKIE } from "@/app/_domains/integration/_helpers/github/oauth-state-cookie";
import { getGitHubOAuthRedirectUri } from "@/app/_domains/integration/_services/github/github-oauth-client";
import {
  createOAuthState,
  setOAuthStateCookie,
} from "@/app/_domains/integration/_services/oauth-state-cookie";
import { auth } from "@/server/auth";
import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const GITHUB_OAUTH_AUTHORIZE_URL = "https://github.com/login/oauth/authorize";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const installationId = searchParams.get("installation_id");
  const setupAction = searchParams.get("setup_action");

  const baseUrl = getAuthBaseUrl();
  const orgSettingsUrl = `${baseUrl}/integrations`;

  if (!installationId || !/^\d+$/.test(installationId)) {
    return NextResponse.redirect(
      `${orgSettingsUrl}?error=missing_installation_id`,
    );
  }

  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    // Rebuild the callback URL using baseUrl to avoid protocol/host mismatches from tunnels
    const callbackUrl = `${baseUrl}/api/github/setup?installation_id=${installationId}&setup_action=${setupAction ?? "install"}`;
    return NextResponse.redirect(
      `${baseUrl}/login?nextUrl=${encodeURIComponent(callbackUrl)}`,
    );
  }

  const activeOrganization = await auth.api.getFullOrganization({
    headers: req.headers,
  });

  if (!activeOrganization) {
    return NextResponse.redirect(`${orgSettingsUrl}?error=no_active_org`);
  }

  const installingMember = await findInstallingMember({
    organizationId: activeOrganization.id,
    userId: session.user.id,
  });

  if (!installingMember) {
    return NextResponse.redirect(`${orgSettingsUrl}?error=insufficient_role`);
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(
      `${orgSettingsUrl}?error=github_not_configured`,
    );
  }

  // Anyone can open this URL with someone else's installation id, so nothing is
  // recorded here: the callback first checks, as the GitHub user, that they can
  // access the installation the state names.
  const state = `${createOAuthState()}.${installationId}`;
  const authorizeUrl = new URL(GITHUB_OAUTH_AUTHORIZE_URL);
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", getGitHubOAuthRedirectUri());
  authorizeUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(authorizeUrl.toString());
  setOAuthStateCookie(response, GITHUB_OAUTH_STATE_COOKIE, state);
  return response;
}
