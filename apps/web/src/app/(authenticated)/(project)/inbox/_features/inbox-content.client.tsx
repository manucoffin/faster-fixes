"use client";

import { DashboardPageContent } from "@/app/_components/dashboard/dashboard-page-content";
import { useActiveProject } from "@/app/_domains/project/active-project/active-project-provider.client";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { FolderOpen } from "lucide-react";
import { OpenFeedbackPausedNotice } from "@/app/(authenticated)/(project)/_features/open-feedback-paused-notice.client";
import { InboxTabs } from "./inbox-tabs.client";
import { NarratedRecordingLimitBanner } from "./narrated-recording-limit-banner.client";

export function InboxContent() {
  const { activeProject, isPending } = useActiveProject();

  if (isPending) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!activeProject) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen />
          </EmptyMedia>
          <EmptyTitle>Select a project</EmptyTitle>
          <EmptyDescription>
            Choose a project from the sidebar to view its feedback inbox.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <DashboardPageContent breadcrumbs={[{ label: "Task board" }]}>
      <div className="flex flex-col gap-4">
        <NarratedRecordingLimitBanner />
        <OpenFeedbackPausedNotice projectId={activeProject.id} />
        <InboxTabs />
      </div>
    </DashboardPageContent>
  );
}
