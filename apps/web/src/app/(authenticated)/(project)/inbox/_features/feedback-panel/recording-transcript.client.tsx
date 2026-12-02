"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { useState } from "react";
import {
  recordingTranscriptNotice,
  recordingTranscriptText,
} from "../../_helpers/recording-transcript";
import { useRequestFeedbackTranscript } from "./use-request-feedback-transcript";

type RecordingTranscriptProps = {
  feedbackId: string;
};

const ACTION_LABEL = { retry: "Retry", transcribe: "Transcribe" } as const;

// Under a narrated Recording's row: the transcript, or the line saying why
// there is none.
export function RecordingTranscript({ feedbackId }: RecordingTranscriptProps) {
  const trpc = useTRPC();
  // The query the stage reads, so opening it after the panel costs no second
  // request.
  const playbackQuery = useQuery(
    trpc.authenticated.projects.feedback.getRecordingPlayback.queryOptions({
      feedbackId,
    }),
  );

  return matchQueryStatus(playbackQuery, {
    Loading: (
      <div className="flex flex-col gap-1.5 px-1">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    ),
    Errored: (error) => (
      <Empty className="p-3">
        <EmptyHeader>
          <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    ),
    Success: ({ data }) => {
      if (!data) return <></>;
      const notice = recordingTranscriptNotice(
        data.transcript,
        data.transcribes,
      );
      if (notice) {
        return (
          <RecordingTranscriptNoticeLine
            feedbackId={feedbackId}
            line={notice.line}
            action={notice.action}
          />
        );
      }
      const text =
        data.transcript?.state === "ready"
          ? recordingTranscriptText(data.entries)
          : null;
      return text ? <RecordingTranscriptText {...text} /> : <></>;
    },
  });
}

type RecordingTranscriptNoticeLineProps = {
  feedbackId: string;
  line: string;
  action: keyof typeof ACTION_LABEL | null;
};

function RecordingTranscriptNoticeLine({
  feedbackId,
  line,
  action,
}: RecordingTranscriptNoticeLineProps) {
  const requestTranscript = useRequestFeedbackTranscript(feedbackId);

  return (
    <div className="flex items-center gap-3 px-1 text-sm text-muted-foreground">
      <p>{line}</p>
      {action && (
        <Button
          variant="outline"
          size="sm"
          className="ml-auto"
          disabled={requestTranscript.isPending}
          onClick={() => requestTranscript.mutate({ feedbackId })}
        >
          {ACTION_LABEL[action]}
        </Button>
      )}
    </div>
  );
}

type RecordingTranscriptTextProps = {
  excerpt: string;
  full: string;
};

function RecordingTranscriptText({
  excerpt,
  full,
}: RecordingTranscriptTextProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="flex flex-col items-start gap-1 px-1 text-sm">
      <p
        className={
          isOpen ? "whitespace-pre-wrap" : "line-clamp-3 text-muted-foreground"
        }
      >
        {isOpen ? full : excerpt}
      </p>
      <Button
        variant="link"
        size="sm"
        className="h-auto px-0"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? "Hide the transcript" : "Read the transcript"}
      </Button>
    </div>
  );
}
