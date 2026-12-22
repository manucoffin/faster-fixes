"use client";

import { useActiveProject } from "@/app/_domains/project/active-project/active-project-provider.client";
import { toLocalCalendarDay } from "@/app/_domains/feedback/_helpers/feedback-due-date";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { matchQueryStatus } from "@/utils/tanstack-query/match-query-status";
import { useQuery } from "@tanstack/react-query";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import { AlertCircle, Archive, Inbox, SquareKanban } from "lucide-react";
import { parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import * as React from "react";
import {
  BOARD_SORTS,
  DEFAULT_BOARD_SORT,
} from "../_helpers/board-column-order";
import { countAwaitingReply } from "../_helpers/board-filters";
import {
  matchesBoardSource,
  parseBoardSource,
  serializeBoardSource,
} from "../_helpers/board-source";
import { ArchiveTab } from "./archive/archive-tab.client";
import { BoardFeedbackPanel } from "./feedback-panel/board-feedback-panel.client";
import { FeedbackFilters } from "./filters/feedback-filters.client";
import { useBoardFilters } from "./filters/use-board-filters";
import { KanbanBoard } from "./kanban/kanban-board.client";

export function InboxTabs() {
  const { activeProject } = useActiveProject();
  if (!activeProject) {
    throw new Error("InboxTabs must render under an active Project.");
  }
  const projectId = activeProject.id;
  const trpc = useTRPC();

  const [view, setView] = useQueryState(
    "view",
    parseAsString.withDefault("board"),
  );
  const [sourceParam, setSourceParam] = useQueryState("source");
  const source = React.useMemo(
    () => parseBoardSource(sourceParam),
    [sourceParam],
  );
  const [sort, setSort] = useQueryState(
    "sort",
    parseAsStringLiteral(BOARD_SORTS).withDefault(DEFAULT_BOARD_SORT),
  );
  const boardFilters = useBoardFilters();
  const [selectedFeedbackId, setSelectedFeedbackId] =
    useQueryState("feedbackId");

  const feedbackQuery = useQuery(
    trpc.authenticated.projects.feedback.list.queryOptions(
      { projectId },
      // The heaviest read of the page: in a batch, every other one waits for it.
      { trpc: { context: { skipBatch: true } } },
    ),
  );
  const awaitingReplyCount = feedbackQuery.data
    ? countAwaitingReply(
        feedbackQuery.data.filter((f) => matchesBoardSource(f, source)),
        boardFilters.filters,
        {
          today: toLocalCalendarDay(new Date()),
          currentMemberId: boardFilters.currentMemberId,
        },
      )
    : null;
  // The sidebar badge reads the same count, so the dot costs no extra request.
  const toHandleCountQuery = useQuery(
    trpc.authenticated.projects.feedback.countToHandle.queryOptions({
      projectId,
    }),
  );
  const hasArchivedAwaitingReply =
    (toHandleCountQuery.data?.archivedAwaitingReplyCount ?? 0) > 0;

  return (
    <div className="flex flex-col gap-4">
      <Tabs value={view} onValueChange={setView}>
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2",
            // One line of fixed height (h-13): the board header sticks right under it.
            view === "board" &&
              "lg:sticky lg:top-0 lg:z-20 lg:-my-2 lg:h-13 lg:flex-nowrap lg:bg-background",
          )}
        >
          <TabsList>
            <TabsTrigger value="board">
              <SquareKanban className="mr-1.5 size-4" />
              Board
            </TabsTrigger>
            <TabsTrigger value="archive">
              <Archive className="mr-1.5 size-4" />
              Archive
              {hasArchivedAwaitingReply && (
                <span
                  role="img"
                  aria-label="Holds feedback awaiting reply"
                  className="ml-1.5 size-1.5 rounded-full bg-violet-500"
                />
              )}
            </TabsTrigger>
          </TabsList>

          {view === "board" && (
            <FeedbackFilters
              projectId={projectId}
              source={source}
              onSourceChange={(next) =>
                void setSourceParam(serializeBoardSource(next))
              }
              sort={sort}
              onSortChange={setSort}
              boardFilters={boardFilters}
              awaitingReplyCount={awaitingReplyCount}
            />
          )}
        </div>

        <TabsContent value="board" className="mt-4">
          {matchQueryStatus(feedbackQuery, {
            Loading: (
              <div className="flex flex-col gap-4">
                <Skeleton className="h-9 w-full rounded-full lg:hidden" />
                <div className="hidden gap-4 lg:grid lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="flex flex-col gap-2">
                      <Skeleton className="h-8 w-full" />
                      <Skeleton className="h-24 w-full" />
                      <Skeleton className="h-24 w-full" />
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-2 lg:hidden">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              </div>
            ),
            Errored: (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <AlertCircle />
                  </EmptyMedia>
                  <EmptyTitle>Failed to load feedback</EmptyTitle>
                  <EmptyDescription>
                    Something went wrong. Please try again later.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ),
            Empty: (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Inbox />
                  </EmptyMedia>
                  <EmptyTitle>No feedback on the board</EmptyTitle>
                  <EmptyDescription>
                    Feedback submitted by reviewers will appear here.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ),
            Success: ({ data: feedback }) => (
              <KanbanBoard
                projectId={projectId}
                feedback={feedback}
                source={source}
                sort={sort}
                boardFilters={boardFilters}
                onSelectFeedback={(id) => setSelectedFeedbackId(id)}
              />
            ),
          })}
        </TabsContent>

        <TabsContent value="archive" className="mt-4">
          <ArchiveTab projectId={projectId} />
        </TabsContent>
      </Tabs>

      <BoardFeedbackPanel
        projectId={projectId}
        feedbackId={selectedFeedbackId}
        onClose={() => void setSelectedFeedbackId(null)}
      />
    </div>
  );
}
