"use client";

import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@workspace/ui/components/badge";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import { format, formatDistanceToNow } from "date-fns";
import { FeedbackTitleText } from "../../_components/feedback-title-text";
import { getFeedbackDetailSections } from "../../_helpers/feedback-detail";
import { formatRecordingSummary } from "../../_helpers/recording-summary";
import { getSelectionFrame } from "../../_helpers/selection-frame";
import type { GetFeedbackDetailOutput } from "../../_services/get-feedback-detail";
import { CopyFeedbackMarkdown } from "./copy-feedback-markdown.client";
import { FeedbackContextTab } from "./feedback-context-tab.client";
import { FeedbackDiagnosticsTab } from "./feedback-diagnostics-tab.client";
import { FeedbackOverviewTab } from "./feedback-overview-tab.client";
import { RecordingPlayer } from "./recording-player.client";

const TAB_CLASS_NAME =
  "flex min-h-0 flex-col gap-5 overflow-y-auto px-5 pt-4 pb-5";

type FeedbackContentColumnProps = {
  feedback: GetFeedbackDetailOutput;
  projectId: string;
  isPlayerOpen: boolean;
  onPlayerOpenChange: (open: boolean) => void;
  onReviewerDeleted: () => void;
};

/** Everything the Feedback says; how it is handled is in the properties rail. */
export function FeedbackContentColumn({
  feedback,
  projectId,
  isPlayerOpen,
  onPlayerOpenChange,
  onReviewerDeleted,
}: FeedbackContentColumnProps) {
  const sections = getFeedbackDetailSections(feedback);

  return (
    <>
      <Tabs defaultValue="overview" className="min-h-0 flex-1 gap-0">
        <div className="flex shrink-0 flex-col gap-3 px-5 pt-5 pb-4">
          {/* Capped, so a long note never pushes the tabs out of the column. */}
          <FeedbackTitleText
            className="max-h-40 overflow-y-auto text-lg leading-snug font-semibold whitespace-pre-wrap"
            text={feedback.description}
            source={feedback.titleSource}
          />
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {feedback.reviewer.name}
              </span>
              {" · "}
              <time title={format(new Date(feedback.createdAt), "PPp")}>
                {formatDistanceToNow(new Date(feedback.createdAt), {
                  addSuffix: true,
                })}
              </time>
            </p>
            <CopyFeedbackMarkdown
              projectId={projectId}
              feedbackId={feedback.id}
            />
          </div>
        </div>

        <TabsList className="mx-5 flex w-auto shrink-0 self-stretch">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="context">Context</TabsTrigger>
          {sections.diagnostics && (
            <TabsTrigger value="diagnostics">
              Diagnostics
              <DiagnosticsCount feedbackId={feedback.id} />
            </TabsTrigger>
          )}
        </TabsList>

        {/* Stays mounted: it holds the frame switch and the open transcript. */}
        <TabsContent
          forceMount
          value="overview"
          className={cn(TAB_CLASS_NAME, "data-[state=inactive]:hidden")}
        >
          <FeedbackOverviewTab
            feedback={feedback}
            onPlayRecording={() => onPlayerOpenChange(true)}
          />
        </TabsContent>

        <TabsContent value="context" className={TAB_CLASS_NAME}>
          <FeedbackContextTab
            feedback={feedback}
            sections={sections}
            projectId={projectId}
            onReviewerDeleted={onReviewerDeleted}
          />
        </TabsContent>

        {sections.diagnostics && (
          <TabsContent value="diagnostics" className={TAB_CLASS_NAME}>
            <FeedbackDiagnosticsTab
              projectId={projectId}
              feedbackId={feedback.id}
            />
          </TabsContent>
        )}
      </Tabs>

      {feedback.recording && (
        <RecordingPlayer
          feedbackId={feedback.id}
          projectId={projectId}
          selectionFrame={getSelectionFrame(feedback.metadata)}
          open={isPlayerOpen}
          onOpenChange={onPlayerOpenChange}
        />
      )}
    </>
  );
}

type DiagnosticsCountProps = {
  feedbackId: string;
};

// The errors the Diagnostics tab holds. Nothing while it loads or fails: the
// tab says so itself once open.
function DiagnosticsCount({ feedbackId }: DiagnosticsCountProps) {
  const trpc = useTRPC();
  const { data: counts } = useQuery(
    trpc.authenticated.projects.feedback.countDiagnostics.queryOptions({
      feedbackId,
    }),
  );
  const summary = counts ? formatRecordingSummary(counts) : null;
  if (!counts || !summary) return null;

  return (
    <>
      <Badge
        aria-hidden
        variant="secondary"
        className="h-4 px-1.5 text-destructive tabular-nums"
      >
        {counts.consoleErrors + counts.failedRequests}
      </Badge>
      <span className="sr-only">{summary}</span>
    </>
  );
}
