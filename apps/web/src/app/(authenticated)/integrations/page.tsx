import { GithubIcon } from "@workspace/ui/components/icons/github-icon";
import { JiraIcon } from "@workspace/ui/components/icons/jira-icon";
import { LinearIcon } from "@workspace/ui/components/icons/linear-icon";
import { McpIcon } from "@workspace/ui/components/icons/mcp-icon";
import { SlackIcon } from "@workspace/ui/components/icons/slack-icon";
import { TrelloIcon } from "@workspace/ui/components/icons/trello-icon";
import Link from "next/link";
import { DashboardSection } from "@/app/(authenticated)/_features/dashboard/dashboard-section";
import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { AgentTokensSection } from "./_features/agent-tokens/agent-tokens-section.client";
import { GitHubIntegrationSection } from "./_features/github/github-integration-section.client";
import { JiraIntegrationSection } from "./_features/jira/jira-integration-section.client";
import { LinearIntegrationSection } from "./_features/linear/linear-integration-section.client";
import { SlackIntegrationSection } from "./_features/slack/slack-integration-section.client";
import { TrelloIntegrationSection } from "./_features/trello/trello-integration-section.client";
import {
  WebhooksPrototypeEndpointPage,
  WebhooksPrototypeSection,
} from "./_features/webhooks-prototype/webhooks-prototype.client";

// PROTOTYPE, throwaway: the webhook management screen is never mounted in a production build.
const showWebhooksPrototype = process.env.NODE_ENV !== "production";

export default async function IntegrationsPage({
  searchParams,
}: PageProps<"/integrations">) {
  // The Trello callback lands here with `?trello=cancelled` when the User
  // declined the consent screen.
  const { trello, variant, endpoint } = await searchParams;

  // PROTOTYPE: variant A opens an endpoint on its own page, simulated here
  // with a search param instead of a real `/integrations/webhooks/[id]` route.
  if (
    showWebhooksPrototype &&
    typeof endpoint === "string" &&
    (variant ?? "A") === "A"
  ) {
    return (
      <DashboardPageContent
        breadcrumbs={[
          { label: "Integrations", link: "/integrations" },
          { label: "Webhooks", link: "/integrations" },
          { label: "Endpoint" },
        ]}
      >
        <WebhooksPrototypeEndpointPage endpointId={endpoint} />
      </DashboardPageContent>
    );
  }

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

        <DashboardSection
          title={
            <span className="flex items-center gap-2.5">
              <McpIcon className="size-6 shrink-0" />
              MCP Server
            </span>
          }
          description={
            <>
              API tokens for authenticating the Faster Fixes MCP server.{" "}
              <Link
                href="/docs/mcp/setup"
                className="text-primary underline underline-offset-4 hover:text-primary/80"
              >
                Setup guide
              </Link>
            </>
          }
          cardTitle="MCP Server"
          cardClassName="lg:max-w-lg"
        >
          <AgentTokensSection />
        </DashboardSection>

        {showWebhooksPrototype && <WebhooksPrototypeSection />}
      </div>
    </DashboardPageContent>
  );
}
