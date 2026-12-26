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
import { TrelloBoardPicker } from "./link-board/trello-board-picker.client";
import { LinkedTrelloBoardView } from "./linked-trello-board-view.client";
import { UnlinkTrelloBoardButton } from "./unlink-board/unlink-trello-board-button.client";

type TrelloSectionProps = {
  projectId: string;
};

export function TrelloSection({ projectId }: TrelloSectionProps) {
  const { data: activeOrg } = useActiveOrganization();
  const { canAccess } = usePlanGate();

  if (!canAccess("trelloIntegration")) {
    return <TrelloWithoutPlan projectId={projectId} />;
  }

  return <TrelloSectionInner orgId={activeOrg?.id} projectId={projectId} />;
}

type TrelloWithoutPlanProps = {
  projectId: string;
};

// A board linked on a paid Plan stays linked: nothing goes through it, and it
// can still be unlinked.
function TrelloWithoutPlan({ projectId }: TrelloWithoutPlanProps) {
  const trpc = useTRPC();

  // The stored link: `getLink` re-reads the board from Trello.
  const linkQuery = useQuery(
    trpc.authenticated.projects.trello.getStoredLink.queryOptions({
      projectId,
    }),
  );

  return matchQueryStatus(linkQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load the Trello board link. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Empty: <IntegrationUpgradePrompt integration="Trello" />,
    Success: ({ data: link }) => (
      <PausedIntegrationAlert
        title="The Trello integration is paused on this plan."
        description={`The link to the Trello board ${link.boardName} is kept as it is. Cards are created and synced again once the plan includes the Trello integration.`}
      >
        <UnlinkTrelloBoardButton projectId={projectId} />
      </PausedIntegrationAlert>
    ),
  });
}

type TrelloSectionInnerProps = {
  orgId: string | undefined;
  projectId: string;
};

function TrelloSectionInner({ orgId, projectId }: TrelloSectionInnerProps) {
  const trpc = useTRPC();

  const installationQuery = useQuery(
    trpc.authenticated.integrations.trello.getInstallation.queryOptions(
      undefined,
      { enabled: !!orgId },
    ),
  );

  return matchQueryStatus(installationQuery, {
    Loading: <Skeleton className="h-16 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load Trello integration. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Empty: (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Connect Trello on the organization&apos;s Integrations page to link a
          Trello board.
        </p>
        <Button variant="link" className="w-fit px-0" asChild>
          <a href="/integrations">Go to integrations</a>
        </Button>
      </div>
    ),
    Success: ({ data: installation }) =>
      // A grant Trello refused cannot serve the pickers, so send the
      // maintainer back to the integrations page to reconnect.
      installation.healthState === "connected" ? (
        <LinkOrPickTrelloBoard projectId={projectId} />
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            The Trello connection needs attention before a Trello board can be
            linked or changed.
          </p>
          <Button variant="link" className="w-fit px-0" asChild>
            <a href="/integrations">Go to integrations</a>
          </Button>
          <ExistingTrelloBoardLink projectId={projectId} />
        </div>
      ),
  });
}

type ExistingTrelloBoardLinkProps = {
  projectId: string;
};

// Without a working Installation, an existing link can no longer be edited,
// but it can always be removed.
function ExistingTrelloBoardLink({ projectId }: ExistingTrelloBoardLinkProps) {
  const trpc = useTRPC();

  const linkQuery = useQuery(
    trpc.authenticated.projects.trello.getLink.queryOptions({ projectId }),
  );

  if (!linkQuery.data) return null;

  return (
    <div className="mt-2 flex flex-col gap-2">
      <p className="text-sm">
        Linked to the Trello board {linkQuery.data.boardName}.
      </p>
      <UnlinkTrelloBoardButton projectId={projectId} />
    </div>
  );
}

type LinkOrPickTrelloBoardProps = {
  projectId: string;
};

function LinkOrPickTrelloBoard({ projectId }: LinkOrPickTrelloBoardProps) {
  const trpc = useTRPC();

  const linkQuery = useQuery(
    trpc.authenticated.projects.trello.getLink.queryOptions({ projectId }),
  );

  const boardsQuery = useQuery(
    trpc.authenticated.projects.trello.listBoards.queryOptions(
      { projectId },
      { enabled: linkQuery.data === null },
    ),
  );

  return matchQueryStatus(linkQuery, {
    Loading: <Skeleton className="h-32 w-full" />,
    Errored: (
      <Alert variant="destructive">
        <AlertDescription>
          Failed to load the Trello board link. Try refreshing the page.
        </AlertDescription>
      </Alert>
    ),
    Success: ({ data: link }) =>
      link ? (
        <LinkedTrelloBoardView projectId={projectId} link={link} />
      ) : (
        matchQueryStatus(boardsQuery, {
          Loading: <Skeleton className="h-32 w-full" />,
          Errored: (error) => (
            <Alert variant="destructive">
              <AlertTitle>Failed to load your Trello boards</AlertTitle>
              <AlertDescription>{getErrorMessage(error)}</AlertDescription>
            </Alert>
          ),
          Empty: (
            <p className="text-sm text-muted-foreground">
              The connected Trello account has no open board. Create one in
              Trello, then come back to link it.
            </p>
          ),
          Success: ({ data: boards }) => (
            <TrelloBoardPicker projectId={projectId} boards={boards} />
          ),
        })
      ),
  });
}
