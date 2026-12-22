"use client";

import { CreateProjectDialog } from "@/app/(authenticated)/_features/sidebar/project/create-project-dialog.client";
import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { FolderOpen, Plus } from "lucide-react";
import { ProjectCard } from "./project-card.client";

const GRID_CLASS_NAME = "grid gap-4 md:grid-cols-2 xl:grid-cols-3";

export function ProjectsPage() {
  const trpc = useTRPC();
  const { data: activeOrganization } = useActiveOrganization();
  const summariesQuery = useQuery(
    trpc.authenticated.projects.listSummaries.queryOptions(
      { organizationId: activeOrganization?.id ?? "" },
      {
        enabled: !!activeOrganization?.id,
        // The board changes these counts without invalidating them, and the
        // shared cache would serve the old ones for 30 seconds.
        refetchOnMount: "always",
      },
    ),
  );

  return (
    <DashboardPageContent
      title="Projects"
      breadcrumbs={[{ label: "Projects" }]}
      // The one create button of the page: the dialog also shows the new
      // Project ID, so it must outlive the switch from empty to filled.
      actions={
        <CreateProjectDialog>
          <Button size="sm">
            <Plus />
            New project
          </Button>
        </CreateProjectDialog>
      }
    >
      {matchQueryStatus(summariesQuery, {
        Loading: (
          <div className={GRID_CLASS_NAME}>
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-36 rounded-xl" />
            <Skeleton className="h-36 rounded-xl" />
          </div>
        ),
        Errored: (error) => (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Failed to load your projects</EmptyTitle>
              <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        Empty: (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderOpen />
              </EmptyMedia>
              <EmptyTitle>No projects yet</EmptyTitle>
              <EmptyDescription>
                Create your first project to start collecting feedback.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ),
        Success: ({ data }) => (
          <ul className={GRID_CLASS_NAME}>
            {data.map((project) => (
              <li key={project.id} className="min-w-0">
                <ProjectCard project={project} />
              </li>
            ))}
          </ul>
        ),
      })}
    </DashboardPageContent>
  );
}
