import { GithubIcon } from "@workspace/ui/components/icons/github-icon";
import { JiraIcon } from "@workspace/ui/components/icons/jira-icon";
import { LinearIcon } from "@workspace/ui/components/icons/linear-icon";
import { SlackIcon } from "@workspace/ui/components/icons/slack-icon";
import { TrelloIcon } from "@workspace/ui/components/icons/trello-icon";
import { KeyRound, Plug } from "lucide-react";
import Link from "next/link";
import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { isApiV1Enabled } from "@/server/api-tokens/is-api-v1-enabled";
import { readMcpSignInFromEnv } from "@/server/auth/mcp-sign-in";
import { AgentTokensSection } from "./_features/agent-tokens/agent-tokens-section.client";
import { GitHubIntegrationSection } from "./_features/github/github-integration-section.client";
import { JiraIntegrationSection } from "./_features/jira/jira-integration-section.client";
import { McpConnectionsSection } from "./_features/mcp-connections/mcp-connections-section.client";
import { LinearIntegrationSection } from "./_features/linear/linear-integration-section.client";
import { SlackIntegrationSection } from "./_features/slack/slack-integration-section.client";
import { TrelloIntegrationSection } from "./_features/trello/trello-integration-section.client";
import { WebhooksSection } from "./_features/webhooks/webhooks-section.client";

const LINK_CLASS_NAME =
  "text-primary underline underline-offset-4 hover:text-primary/80";

export default async function IntegrationsPage({
  searchParams,
}: PageProps<"/integrations">) {
  // The Trello callback lands here with `?trello=cancelled` when the User
  // declined the consent screen.
  const { trello } = await searchParams;
  // Sign-in is offered over HTTPS or on localhost only; elsewhere the API
  // token is the one way in, and the section would promise what cannot finish.
  const mcpSignIn = readMcpSignInFromEnv();

  return (
    <DashboardPageContent breadcrumbs={[{ label: "Integrations" }]}>
      <div className="flex flex-col gap-12">
        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <GithubIcon className="size-6 shrink-0" />
              GitHub
            </span>
          }
          description="Connect your GitHub account to automatically create issues from feedback."
          cardTitle="GitHub integration"
          cardClassName="lg:max-w-lg"
        >
          <GitHubIntegrationSection />
        </DashboardSection>

        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <LinearIcon colored className="size-6 shrink-0" />
              Linear
            </span>
          }
          description="Connect your Linear workspace to mirror feedback into Linear as issues."
          cardTitle="Linear integration"
          cardClassName="lg:max-w-lg"
        >
          <LinearIntegrationSection />
        </DashboardSection>

        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <JiraIcon colored className="size-6 shrink-0" />
              Jira
            </span>
          }
          description="Connect your Jira Cloud site to mirror feedback into Jira as issues."
          cardTitle="Jira integration"
          cardClassName="lg:max-w-lg"
        >
          <JiraIntegrationSection />
        </DashboardSection>

        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <TrelloIcon colored className="size-6 shrink-0" />
              Trello
            </span>
          }
          description="Connect your Trello account to mirror feedback into Trello as cards."
          cardTitle="Trello integration"
          cardClassName="lg:max-w-lg"
        >
          <TrelloIntegrationSection consentCancelled={trello === "cancelled"} />
        </DashboardSection>

        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <SlackIcon colored className="size-6 shrink-0" />
              Slack
            </span>
          }
          description="Connect your Slack workspace to get a message when new feedback arrives."
          cardTitle="Slack integration"
          cardClassName="lg:max-w-lg"
        >
          <SlackIntegrationSection />
        </DashboardSection>

        {mcpSignIn && (
          <DashboardSection
            title={
              <span className="flex items-center gap-2.5">
                <Plug className="size-6 shrink-0" />
                MCP connections
              </span>
            }
            description={
              <>
                Add the server&apos;s URL to your MCP client and sign in. The
                client acts as you, with the permissions you choose. For
                autonomous agents, CI, Cursor or the npm bridge, use an API
                token.{" "}
                <Link href="/docs/mcp/setup" className={LINK_CLASS_NAME}>
                  MCP setup guide
                </Link>
              </>
            }
            cardTitle="MCP connections"
            cardClassName="lg:max-w-lg"
          >
            <McpConnectionsSection mcpServerUrl={mcpSignIn.resource} />
          </DashboardSection>
        )}

        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <KeyRound className="size-6 shrink-0" />
              API tokens
            </span>
          }
          description={
            <>
              Tokens for the REST API, autonomous agents, CI, scripts, the npm
              bridge and MCP clients that cannot sign in.{" "}
              <Link
                href="/docs/api-reference/overview"
                className={LINK_CLASS_NAME}
              >
                REST API docs
              </Link>
              {" · "}
              <Link href="/docs/mcp/setup" className={LINK_CLASS_NAME}>
                MCP setup guide
              </Link>
            </>
          }
          cardTitle="API tokens"
          cardClassName="lg:max-w-lg"
        >
          <AgentTokensSection apiV1Ended={!isApiV1Enabled()} />
        </DashboardSection>

        <WebhooksSection />
      </div>
    </DashboardPageContent>
  );
}
