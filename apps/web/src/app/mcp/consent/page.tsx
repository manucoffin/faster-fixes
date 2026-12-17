import { PublicMessage } from "@/app/_components/public-message";
import { loginUrl, onboardingUrl } from "@/app/_constants/routes";
import { MCP_SIGN_IN_EXPIRED_MESSAGE } from "@/app/_domains/auth/_helpers/mcp-sign-in-expired-message";
import { getMcpSignInQuery } from "@/app/_domains/auth/_services/get-mcp-sign-in-query";
import { auth } from "@/server/auth";
import type { PageParams } from "@/types/next";
import { Button } from "@workspace/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";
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
      return (
        <PublicMessage
          title="No Organization"
          description="A client connects to an Organization. Create one, then connect again from your client."
        >
          <div className="flex justify-center">
            <Button asChild>
              <Link href={onboardingUrl}>Create an Organization</Link>
            </Button>
          </div>
        </PublicMessage>
      );
    case "several-organizations":
      return (
        <PublicMessage
          title="Several Organizations"
          description="Connecting a client to one of several Organizations is not available yet. Use an API token instead."
        />
      );
    case "ready":
      return (
        <McpConsentForm
          clientName={request.clientName}
          clientDomain={request.clientDomain}
          redirectUri={query.get("redirect_uri") ?? ""}
          organizationName={request.organizationName}
          groups={request.groups}
          currentGroupIds={request.currentGroupIds}
        />
      );
  }
}
