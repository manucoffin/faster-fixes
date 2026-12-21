"use client";

import { getFeedbackStatusAppearance } from "@/app/_domains/feedback/_components/feedback-status-appearance";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@workspace/ui/components/tabs";
import { cn } from "@workspace/ui/lib/utils";
import { parseAsBoolean, useQueryState } from "nuqs";
import type { ReactNode } from "react";
import { getFeedbackDetailSections } from "../../_helpers/feedback-detail";
import type { GetFeedbackDetailOutput } from "../../_services/get-feedback-detail";
import { FeedbackContentColumn } from "./feedback-content-column.client";
import { FeedbackConversationColumn } from "./feedback-conversation-column.client";
import { FeedbackPropertiesRail } from "./feedback-properties-rail.client";

type FeedbackItem = GetFeedbackDetailOutput;

// A column from `lg` up, a tab panel under it: every pane stays mounted so the
// columns render side by side, and only the inactive tabs hide below `lg`.
const PANE_CLASS_NAME = "min-h-0 max-lg:data-[state=inactive]:hidden";

type FeedbackDetailPanelProps = {
  feedback: FeedbackItem | null;
  /** What an open Sheet shows without a Feedback: loading, or not found. */
  fallback?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  hasGitHubLink?: boolean;
  hasLinearLink?: boolean;
  hasJiraLink?: boolean;
  hasTrelloLink?: boolean;
};

export function FeedbackDetailPanel({
  feedback,
  fallback = null,
  open,
  onOpenChange,
  projectId,
  hasGitHubLink = false,
  hasLinearLink = false,
  hasJiraLink = false,
  hasTrelloLink = false,
}: FeedbackDetailPanelProps) {
  // Beside `feedbackId` in the address, so a link can land on the player.
  const [isPlayerOpen, setIsPlayerOpen] = useQueryState(
    "player",
    parseAsBoolean.withDefault(false),
  );

  if (!feedback && !fallback) return null;

  const handleOpenChange = (next: boolean) => {
    if (!next) void setIsPlayerOpen(null);
    onOpenChange(next);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className="w-full gap-0 overflow-hidden sm:max-w-7xl">
        <SheetTitle className="sr-only">Feedback detail</SheetTitle>
        <SheetDescription className="sr-only">
          View and manage feedback details
        </SheetDescription>

        {feedback ? (
          <FeedbackDetail
            feedback={feedback}
            projectId={projectId}
            isPlayerOpen={isPlayerOpen}
            onPlayerOpenChange={(next) => void setIsPlayerOpen(next || null)}
            hasGitHubLink={hasGitHubLink}
            hasLinearLink={hasLinearLink}
            hasJiraLink={hasJiraLink}
            hasTrelloLink={hasTrelloLink}
            // Deleting the Reviewer deletes this Feedback with them.
            onReviewerDeleted={() => handleOpenChange(false)}
          />
        ) : (
          fallback
        )}
      </SheetContent>
    </Sheet>
  );
}

type FeedbackDetailProps = {
  feedback: FeedbackItem;
  projectId: string;
  isPlayerOpen: boolean;
  onPlayerOpenChange: (open: boolean) => void;
  hasGitHubLink: boolean;
  hasLinearLink: boolean;
  hasJiraLink: boolean;
  hasTrelloLink: boolean;
  onReviewerDeleted: () => void;
};

function FeedbackDetail({
  feedback,
  projectId,
  isPlayerOpen,
  onPlayerOpenChange,
  hasGitHubLink,
  hasLinearLink,
  hasJiraLink,
  hasTrelloLink,
  onReviewerDeleted,
}: FeedbackDetailProps) {
  const sections = getFeedbackDetailSections(feedback);

  return (
    <>
      <div
        className={cn(
          "h-1 w-full shrink-0",
          getFeedbackStatusAppearance(feedback.status).swatchClassName,
        )}
      />

      <Tabs
        defaultValue="conversation"
        className="min-h-0 flex-1 gap-0 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_15rem] lg:grid-rows-[minmax(0,1fr)]"
      >
        <TabsList className="mt-3 mr-12 mb-1 ml-4 shrink-0 lg:hidden">
          <TabsTrigger value="feedback">Feedback</TabsTrigger>
          <TabsTrigger value="conversation">Conversation</TabsTrigger>
          <TabsTrigger value="properties">Properties</TabsTrigger>
        </TabsList>

        <TabsContent
          forceMount
          value="feedback"
          className={cn(
            PANE_CLASS_NAME,
            "flex min-w-0 flex-col gap-5 overflow-y-auto p-5",
          )}
        >
          <FeedbackContentColumn
            feedback={feedback}
            sections={sections}
            projectId={projectId}
            isPlayerOpen={isPlayerOpen}
            onPlayerOpenChange={onPlayerOpenChange}
          />
        </TabsContent>

        <TabsContent
          forceMount
          value="conversation"
          className={cn(PANE_CLASS_NAME, "flex min-w-0 flex-col lg:border-l")}
        >
          <FeedbackConversationColumn feedbackId={feedback.id} />
        </TabsContent>

        <TabsContent
          forceMount
          value="properties"
          className={cn(
            PANE_CLASS_NAME,
            "flex min-w-0 flex-col gap-5 overflow-y-auto bg-muted/30 p-5 lg:border-l lg:pt-12",
          )}
        >
          <FeedbackPropertiesRail
            feedback={feedback}
            sections={sections}
            projectId={projectId}
            hasGitHubLink={hasGitHubLink}
            hasLinearLink={hasLinearLink}
            hasJiraLink={hasJiraLink}
            hasTrelloLink={hasTrelloLink}
            onReviewerDeleted={onReviewerDeleted}
          />
        </TabsContent>
      </Tabs>
    </>
  );
}
