import { PublicMessage } from "@/app/_components/public-message";
import { loginUrl, mcpOrganizationUrl } from "@/app/_constants/routes";
import { MCP_SIGN_IN_EXPIRED_MESSAGE } from "@/app/_domains/auth/_helpers/mcp-sign-in-expired-message";
import { getMcpSignInQuery } from "@/app/_domains/auth/_services/get-mcp-sign-in-query";
import { auth } from "@/server/auth";
import { readPickedOrganizationId } from "@/server/auth/mcp-flow-organization";
import type { PageParams } from "@/types/next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { McpConsentForm } from "./_features/mcp-consent-form.client";
import { getMcpConsentRequest } from "./_services/get-mcp-consent-request";

export default async function McpConsentPage({ searchParams }: PageParams) {
  const signedQuery = await getMcpSignInQuery(await searchParams);
  if (signedQuery.kind !== "valid") {
    return (
      <PublicMessage
        title="Sign-in expired"
        description={MCP_SIGN_IN_EXPIRED_MESSAGE}
      />
    );
  }
  const { query } = signedQuery;

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(`${loginUrl}?${query.toString()}`);

  if (session.session.impersonatedBy) {
    return (
      <PublicMessage
        title="Not available while impersonating"
        description="A client cannot be authorized from an impersonated session. Stop impersonating, then sign in as yourself."
      />
    );
  }

  const request = await getMcpConsentRequest({
    userId: session.user.id,
    clientId: query.get("client_id") ?? "",
    requestedScopes: (query.get("scope") ?? "").split(" ").filter(Boolean),
    pickedOrganizationId: readPickedOrganizationId(query, await cookies()),
  });

  switch (request.kind) {
    case "unknown-client":
      return (
        <PublicMessage
          title="Sign-in expired"
          description={MCP_SIGN_IN_EXPIRED_MESSAGE}
        />
      );
    case "no-organization":
    case "no-choice":
      // The picker, with this page's query, so the flow continues from there.
      return redirect(`${mcpOrganizationUrl}?${query.toString()}`);
    case "ready":
      return (
        <McpConsentForm
          clientName={request.clientName}
          clientDomain={request.clientDomain}
          redirectUri={query.get("redirect_uri") ?? ""}
          organizationName={request.organizationName}
          changeOrganizationQuery={
            request.canChangeOrganization ? query.toString() : null
          }
          groups={request.groups}
          currentGroupIds={request.currentGroupIds}
        />
      );
  }
}
