import { GITHUB_OAUTH_STATE_COOKIE } from "@/app/_domains/integration/_helpers/github/oauth-state-cookie";
import { findInstallingMember } from "@/app/_domains/integration/_services/find-installing-member";
import { findUserGitHubInstallation } from "@/app/_domains/integration/_services/github/find-user-github-installation";
import { exchangeGitHubOAuthCode } from "@/app/_domains/integration/_services/github/github-oauth-client";
import { upsertGitHubInstallation } from "@/app/_domains/integration/_services/github/upsert-github-installation";
import {
  clearOAuthStateCookie,
  isValidOAuthState,
} from "@/app/_domains/integration/_services/oauth-state-cookie";
import { auth } from "@/server/auth";
import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";
import { type NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const integrationsUrl = `${getAuthBaseUrl()}/integrations`;
  const { searchParams } = req.nextUrl;

  const code = searchParams.get("code");
  const stateParam = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    return NextResponse.redirect(
      `${integrationsUrl}?error=github_oauth_${encodeURIComponent(error)}`,
    );
  }

  if (!code || !stateParam) {
    return NextResponse.redirect(
      `${integrationsUrl}?error=github_missing_code_or_state`,
    );
  }

  if (!isValidOAuthState(req, GITHUB_OAUTH_STATE_COOKIE, stateParam)) {
    return NextResponse.redirect(
      `${integrationsUrl}?error=github_state_mismatch`,
    );
  }

  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.redirect(`${integrationsUrl}?error=not_authenticated`);
  }

  const activeOrganization = await auth.api.getFullOrganization({
    headers: req.headers,
  });
  if (!activeOrganization) {
    return NextResponse.redirect(`${integrationsUrl}?error=no_active_org`);
  }

  const installingMember = await findInstallingMember({
    organizationId: activeOrganization.id,
    userId: session.user.id,
  });
  if (!installingMember) {
    return NextResponse.redirect(`${integrationsUrl}?error=insufficient_role`);
  }

  let accessToken;
  try {
    accessToken = await exchangeGitHubOAuthCode(code);
  } catch {
    return NextResponse.redirect(
      `${integrationsUrl}?error=github_token_exchange_failed`,
    );
  }

  // The setup route wrote the state as `<random>.<installation id>`.
  const installationId = Number(stateParam.split(".").at(-1));
  const account = await findUserGitHubInstallation({
    accessToken,
    installationId,
  });
  if (!account) {
    return NextResponse.redirect(
      `${integrationsUrl}?error=installation_not_found`,
    );
  }

  await upsertGitHubInstallation({
    organizationId: activeOrganization.id,
    installationId,
    installedById: installingMember.id,
    account,
  });

  const response = NextResponse.redirect(`${integrationsUrl}?github=connected`);
  clearOAuthStateCookie(response, GITHUB_OAUTH_STATE_COOKIE);
  return response;
}
