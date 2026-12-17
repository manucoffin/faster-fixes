import { PublicMessage } from "@/app/_components/public-message";
import { loginUrl, onboardingUrl } from "@/app/_constants/routes";
import { auth } from "@/server/auth";
import type { PageParams } from "@/types/next";
import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { Button } from "@workspace/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { McpConsentForm } from "./_features/mcp-consent-form.client";
import { getMcpConsentRequest } from "./_services/get-mcp-consent-request";

const EXPIRED =
  "This sign-in has expired. Start again from your client." as const;

/** The query as the provider signed it, one entry per value. */
function toSearchParams(query: Awaited<PageParams["searchParams"]>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of [value].flat()) {
      if (item !== undefined) params.append(key, item);
    }
  }
  return params;
}

export default async function McpConsentPage({ searchParams }: PageParams) {
  const query = toSearchParams(await searchParams);
  const { secret } = await auth.$context;
  if (!(await verifyOAuthQueryParams(query.toString(), secret))) {
    return <PublicMessage title="Sign-in expired" description={EXPIRED} />;
  }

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
      return <PublicMessage title="Sign-in expired" description={EXPIRED} />;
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
