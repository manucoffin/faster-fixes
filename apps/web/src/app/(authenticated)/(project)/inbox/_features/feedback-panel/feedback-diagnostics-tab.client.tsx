"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { getErrorMessage } from "@/utils/error/get-error-message";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import type {
  ConsoleEntry,
  DiagnosticTrail,
  NetworkEntry,
} from "@fasterfixes/core";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { ListX } from "lucide-react";
import {
  consoleRepeatLabel,
  diagnosticTrailLeftOutLine,
  pickDiagnosticStream,
  readDiagnosticTrailLeftOut,
} from "../../_helpers/diagnostic-trail-lines";

type FeedbackDiagnosticsTabProps = {
  projectId: string;
  feedbackId: string;
};

/**
 * The console and network activity captured before the Feedback was sent. Read
 * once the tab is open: neither the board nor the Sheet loads the trail.
 */
export function FeedbackDiagnosticsTab({
  projectId,
  feedbackId,
}: FeedbackDiagnosticsTabProps) {
  const trpc = useTRPC();
  const diagnosticsQuery = useQuery(
    trpc.authenticated.projects.feedback.getDiagnostics.queryOptions({
      projectId,
      feedbackId,
    }),
  );

  return matchQueryStatus(diagnosticsQuery, {
    Loading: (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-40 w-full" />
      </div>
    ),
    Errored: (error) => (
      <Empty>
        <EmptyHeader>
          <EmptyTitle className="text-sm">
            Failed to load diagnostics
          </EmptyTitle>
          <EmptyDescription>{getErrorMessage(error)}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    ),
    Empty: (
      <Empty>
        <EmptyHeader>
          <EmptyTitle className="text-sm">No diagnostics</EmptyTitle>
          <EmptyDescription>
            No diagnostics were captured for this feedback.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    ),
    Success: ({ data }) => <DiagnosticsTabs trail={data} />,
  });
}

type DiagnosticsTabsProps = {
  trail: DiagnosticTrail;
};

function DiagnosticsTabs({ trail }: DiagnosticsTabsProps) {
  const consoleCount = trail.console.length;
  const networkCount = trail.network.length;
  const leftOutLine = diagnosticTrailLeftOutLine(
    readDiagnosticTrailLeftOut(trail),
  );

  return (
    <Tabs defaultValue={pickDiagnosticStream(trail)}>
      {leftOutLine && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ListX aria-hidden className="size-3.5 shrink-0" />
          {leftOutLine}
        </p>
      )}
      <TabsList>
        <TabsTrigger value="console">Console ({consoleCount})</TabsTrigger>
        <TabsTrigger value="network">Network ({networkCount})</TabsTrigger>
      </TabsList>

      <TabsContent value="console">
        {consoleCount === 0 ? (
          <EmptyRow text="No console output captured." />
        ) : (
          <ul className="divide-y rounded-md border">
            {trail.console.map((entry, i) => (
              <ConsoleRow key={`${entry.timestamp}-${i}`} entry={entry} />
            ))}
          </ul>
        )}
      </TabsContent>

      <TabsContent value="network">
        {networkCount === 0 ? (
          <EmptyRow text="No network requests captured." />
        ) : (
          <ul className="divide-y rounded-md border">
            {trail.network.map((entry, i) => (
              <NetworkRow key={`${entry.timestamp}-${i}`} entry={entry} />
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}

type ConsoleRowProps = {
  entry: ConsoleEntry;
};

function ConsoleRow({ entry }: ConsoleRowProps) {
  const isError = entry.level === "error" || entry.level === "warn";
  const repeatLabel = consoleRepeatLabel(entry.count);
  return (
    <li className="flex gap-2 px-3 py-1.5 font-mono text-xs">
      <span
        className={`shrink-0 uppercase ${
          isError ? "text-destructive" : "text-muted-foreground"
        }`}
      >
        {entry.level}
      </span>
      <span className="min-w-0 flex-1 break-all whitespace-pre-wrap">
        {entry.message}
      </span>
      {repeatLabel && (
        <span
          aria-label={`Repeated ${entry.count} times`}
          className="shrink-0 rounded bg-muted px-1 text-muted-foreground tabular-nums"
        >
          {repeatLabel}
        </span>
      )}
    </li>
  );
}

type NetworkRowProps = {
  entry: NetworkEntry;
};

function NetworkRow({ entry }: NetworkRowProps) {
  const failed = entry.status === 0 || entry.status >= 400;
  return (
    <li className="flex items-center gap-2 px-3 py-1.5 font-mono text-xs">
      <span className="w-12 shrink-0 text-muted-foreground">
        {entry.method}
      </span>
      <span className="flex-1 truncate" title={entry.url}>
        {entry.url}
      </span>
      <span
        className={`w-10 shrink-0 text-right ${
          failed ? "text-destructive" : "text-muted-foreground"
        }`}
      >
        {entry.status === 0 ? "err" : entry.status}
      </span>
      <span className="w-14 shrink-0 text-right text-muted-foreground">
        {Math.round(entry.duration)}ms
      </span>
    </li>
  );
}

type EmptyRowProps = {
  text: string;
};

function EmptyRow({ text }: EmptyRowProps) {
  return (
    <p className="py-8 text-center text-sm text-muted-foreground">{text}</p>
  );
}
