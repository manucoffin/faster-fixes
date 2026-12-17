import { PublicMessage } from "@/app/_components/public-message";
import { loginUrl, onboardingUrl } from "@/app/_constants/routes";
import { MCP_SIGN_IN_EXPIRED_MESSAGE } from "@/app/_domains/auth/_helpers/mcp-sign-in-expired-message";
import { getMcpSignInQuery } from "@/app/_domains/auth/_services/get-mcp-sign-in-query";
import { getRoleLabel } from "@/app/_domains/organization";
import { auth } from "@/server/auth";
import { readPickedOrganizationId } from "@/server/auth/mcp-flow-organization";
import type { PageParams } from "@/types/next";
import { Button } from "@workspace/ui/components/button";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { McpOrganizationPicker } from "./_features/mcp-organization-picker.client";
import { getMcpOrganizationChoices } from "./_services/get-mcp-organization-choices";

export default async function McpOrganizationPage({
  searchParams,
}: PageParams) {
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

  const choices = await getMcpOrganizationChoices({
    userId: session.user.id,
    clientId: query.get("client_id") ?? "",
    pickedOrganizationId: readPickedOrganizationId(query, await cookies()),
    activeOrganizationId: session.session.activeOrganizationId ?? null,
  });

  switch (choices.kind) {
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
    case "ready":
      return (
        <McpOrganizationPicker
          clientName={choices.clientName}
          organizations={choices.organizations.map(({ id, name, role }) => ({
            id,
            name,
            roleLabel: getRoleLabel(role),
          }))}
          preselectedId={choices.preselectedId}
        />
      );
  }
}
