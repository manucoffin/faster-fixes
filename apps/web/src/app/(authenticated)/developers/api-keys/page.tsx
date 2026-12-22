import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { isApiV1Enabled } from "@/server/api-tokens/is-api-v1-enabled";
import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";
import { ApiKeysTabs } from "./_features/api-keys-tabs.client";

export default function ApiKeysPage() {
  // Sign-in is offered over HTTPS or on localhost only; elsewhere the API
  // token is the one way in, and the tab would promise what cannot finish.
  const mcpSignIn = readMcpSignInFromEnv();

  return (
    <DashboardPageContent
      breadcrumbs={[{ label: "Organization" }, { label: "API keys" }]}
    >
      <ApiKeysTabs
        apiV1Ended={!isApiV1Enabled()}
        mcpServerUrl={mcpSignIn?.resource ?? null}
      />
    </DashboardPageContent>
  );
}
