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
import { TeamPicker } from "./link-team/team-picker.client";
import { LinkedTeamView } from "./linked-team-view.client";
import { UnlinkTeamButton } from "./unlink-team/unlink-team-button.client";

type LinearSectionProps = {
  projectId: string;
};

export function LinearSection({ projectId }: LinearSectionProps) {
  const { data: activeOrg } = useActiveOrganization();
  const { canAccess } = usePlanGate();

  if (!canAccess("linearIntegration")) {
    return <LinearWithoutPlan projectId={projectId} />;
  }

  return <LinearSectionInner orgId={activeOrg?.id} projectId={projectId} />;
}

type LinearWithoutPlanProps = {
  projectId: string;
};

// A team linked on a paid Plan stays linked: nothing goes through it, and it
// can still be unlinked.
function LinearWithoutPlan({ projectId }: LinearWithoutPlanProps) {
  const trpc = useTRPC();

  const linkQuery = useQuery(
    trpc.authenticated.projects.linear.getLink.queryOptions({ projectId }),
  );

  return matchQueryStatus(linkQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load Linear team link. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Empty: <IntegrationUpgradePrompt integration="Linear" />,
    Success: ({ data: link }) => (
      <PausedIntegrationAlert
        title="The Linear integration is paused on this plan."
        description={`The link to the Linear team ${link.teamName} is kept as it is. Issues are created and synced again once the plan includes the Linear integration.`}
      >
        <UnlinkTeamButton projectId={projectId} />
      </PausedIntegrationAlert>
    ),
  });
}

type LinearSectionInnerProps = {
  orgId: string | undefined;
  projectId: string;
};

function LinearSectionInner({ orgId, projectId }: LinearSectionInnerProps) {
  const trpc = useTRPC();

  const installationQuery = useQuery(
    trpc.authenticated.integrations.linear.getInstallation.queryOptions(
      undefined,
      { enabled: !!orgId },
    ),
  );

  return matchQueryStatus(installationQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load Linear integration. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Empty: (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Connect Linear on the organization&apos;s Integrations page to link a
          team.
        </p>
        <Button variant="link" className="w-fit px-0" asChild>
          <a href="/integrations">Go to integrations</a>
        </Button>
      </div>
    ),
    Success: ({ data: installation }) => (
      <LinkOrPickTeam
        projectId={projectId}
        workspaceUrlKey={installation.linearOrgUrlKey}
      />
    ),
  });
}

type LinkOrPickTeamProps = {
  projectId: string;
  workspaceUrlKey: string;
};

function LinkOrPickTeam({ projectId, workspaceUrlKey }: LinkOrPickTeamProps) {
  const trpc = useTRPC();

  const linkQuery = useQuery(
    trpc.authenticated.projects.linear.getLink.queryOptions({ projectId }),
  );

  const teamsQuery = useQuery(
    trpc.authenticated.projects.linear.listTeams.queryOptions(undefined, {
      enabled: !linkQuery.data,
    }),
  );

  return matchQueryStatus(linkQuery, {
    Loading: <Skeleton className="h-32 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load Linear team link. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Success: ({ data: link }) =>
      link ? (
        <LinkedTeamView
          projectId={projectId}
          link={link}
          workspaceUrlKey={workspaceUrlKey}
        />
      ) : (
        matchQueryStatus(teamsQuery, {
          Loading: <Skeleton className="h-32 w-full" />,
          Errored: (error) => (
            <Alert variant="destructive">
              <AlertTitle>Failed to load your Linear teams</AlertTitle>
              <AlertDescription>{getErrorMessage(error)}</AlertDescription>
            </Alert>
          ),
          Success: ({ data: teams }) => (
            <TeamPicker projectId={projectId} teams={teams ?? []} />
          ),
        })
      ),
  });
}
