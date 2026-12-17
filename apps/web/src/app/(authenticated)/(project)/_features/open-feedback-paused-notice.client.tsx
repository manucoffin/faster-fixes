"use client";

import type { GetOpenFeedbackPauseOutput } from "@/app/(authenticated)/(project)/_services/get-open-feedback-pause";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { PauseCircle } from "lucide-react";
import Link from "next/link";

type OpenFeedbackPausedNoticeProps = {
  projectId: string;
};

/**
 * Tells every Member that visitors of the Project's Open origins can no
 * longer send feedback this hour. Not dismissible: it leaves with the first
 * read after the window is over. Renders nothing while loading or on a failed
 * read, since it gates nothing.
 */
export function OpenFeedbackPausedNotice({
  projectId,
}: OpenFeedbackPausedNoticeProps) {
  const trpc = useTRPC();
  const pauseQuery = useQuery(
    trpc.authenticated.projects.getOpenFeedbackPause.queryOptions(
      { projectId },
      // The window ends on its own: read again so the notice leaves with it.
      { refetchInterval: 60_000 },
    ),
  );

  return matchQueryStatus(pauseQuery, {
    Loading: <></>,
    Errored: <></>,
    Empty: <></>,
    Success: ({ data: pause }) =>
      pause.paused ? <PausedAlert pause={pause} /> : <></>,
  });
}

type PausedAlertProps = {
  pause: Extract<GetOpenFeedbackPauseOutput, { paused: true }>;
};

function PausedAlert({ pause }: PausedAlertProps) {
  return (
    <Alert>
      <PauseCircle />
      <AlertTitle>Open feedback is paused</AlertTitle>
      <AlertDescription>
        <p>
          Visitors of your open origins sent the most feedback allowed in an
          hour. They can send feedback again at {formatTime(pause.resumesAt)}.
          Feedback from invited reviewers is not affected.
        </p>
        {pause.canManage ? (
          <Button variant="outline" size="sm" className="mt-2" asChild>
            <Link href="/settings#open-origins">Manage open origins</Link>
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}

function formatTime(date: Date) {
  return new Date(date).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}
