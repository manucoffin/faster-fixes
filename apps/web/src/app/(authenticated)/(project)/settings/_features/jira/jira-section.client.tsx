"use client";

import { usePlanGate } from "@/app/_domains/subscription";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { IntegrationUpgradePrompt } from "../../_components/integration-upgrade-prompt";
import { PausedIntegrationAlert } from "../../_components/paused-integration-alert";
import { JiraProjectPicker } from "./link-project/jira-project-picker.client";
import { LinkedJiraProjectView } from "./linked-jira-project-view.client";
import { UnlinkJiraProjectButton } from "./unlink-project/unlink-jira-project-button.client";

type JiraSectionProps = {
  projectId: string;
};

export function JiraSection({ projectId }: JiraSectionProps) {
  const { data: activeOrg } = useActiveOrganization();
  const { canAccess } = usePlanGate();

  if (!canAccess("jiraIntegration")) {
    return <JiraWithoutPlan projectId={projectId} />;
  }

  return <JiraSectionInner orgId={activeOrg?.id} projectId={projectId} />;
}

type JiraWithoutPlanProps = {
  projectId: string;
};

// A Jira project linked on a paid Plan stays linked: nothing goes through it,
// and it can still be unlinked.
function JiraWithoutPlan({ projectId }: JiraWithoutPlanProps) {
  const trpc = useTRPC();

  const linkQuery = useQuery(
    trpc.authenticated.projects.jira.getLink.queryOptions({ projectId }),
  );

  return matchQueryStatus(linkQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load the Jira project link. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Empty: <IntegrationUpgradePrompt integration="Jira" />,
    Success: ({ data: link }) => (
      <PausedIntegrationAlert
        title="The Jira integration is paused on this plan."
        description={`The link to the Jira project ${link.jiraProjectName} is kept as it is. Issues are created and synced again once the plan includes the Jira integration.`}
      >
        <UnlinkJiraProjectButton projectId={projectId} />
      </PausedIntegrationAlert>
    ),
  });
}

type JiraSectionInnerProps = {
  orgId: string | undefined;
  projectId: string;
};

function JiraSectionInner({ orgId, projectId }: JiraSectionInnerProps) {
  const trpc = useTRPC();

  const installationQuery = useQuery(
    trpc.authenticated.integrations.jira.getInstallation.queryOptions(
      undefined,
      { enabled: !!orgId },
    ),
  );

  return matchQueryStatus(installationQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load Jira integration. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Empty: (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Connect a Jira site on the organization&apos;s Integrations page to
          link a Jira project.
        </p>
        <Button variant="link" className="w-fit px-0" asChild>
          <a href="/integrations">Go to integrations</a>
        </Button>
      </div>
    ),
    Success: ({ data: installation }) =>
      // A site that was never finalized or lost its authorization cannot serve
      // the pickers, so send the maintainer back to the integrations page.
      installation.healthState === "connected" ? (
        <LinkOrPickJiraProject
          projectId={projectId}
          siteUrl={installation.siteUrl}
        />
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            The Jira connection needs attention before a Jira project can be
            linked.
          </p>
          <Button variant="link" className="w-fit px-0" asChild>
            <a href="/integrations">Go to integrations</a>
          </Button>
        </div>
      ),
  });
}

type LinkOrPickJiraProjectProps = {
  projectId: string;
  siteUrl: string;
};

function LinkOrPickJiraProject({
  projectId,
  siteUrl,
}: LinkOrPickJiraProjectProps) {
  const trpc = useTRPC();

  const linkQuery = useQuery(
    trpc.authenticated.projects.jira.getLink.queryOptions({ projectId }),
  );

  const jiraProjectsQuery = useQuery(
    trpc.authenticated.projects.jira.listProjects.queryOptions(
      { projectId },
      { enabled: !linkQuery.data },
    ),
  );

  return matchQueryStatus(linkQuery, {
    Loading: <Skeleton className="h-32 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load the Jira project link. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Success: ({ data: link }) =>
      link ? (
        <LinkedJiraProjectView
          projectId={projectId}
          link={link}
          siteUrl={siteUrl}
        />
      ) : (
        matchQueryStatus(jiraProjectsQuery, {
          Loading: <Skeleton className="h-32 w-full" />,
          Errored: (error) => (
            <Alert variant="destructive">
              <AlertTitle>Failed to load your Jira projects</AlertTitle>
              <AlertDescription>{getErrorMessage(error)}</AlertDescription>
            </Alert>
          ),
          Success: ({ data: jiraProjects }) => (
            <JiraProjectPicker
              projectId={projectId}
              jiraProjects={jiraProjects ?? []}
            />
          ),
        })
      ),
  });
}
