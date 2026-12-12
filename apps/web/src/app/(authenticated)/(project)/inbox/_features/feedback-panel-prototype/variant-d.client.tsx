"use client";

// PROTOTYPE, throwaway. Variant D, "Three columns, chat": born from the
// reaction to A, B and C. The Feedback on the left, the conversation in the
// middle, the properties rail on the right, each scrolling alone. The
// conversation column is the wider of the two: the Screenshot opens full
// screen on a click, so the Feedback column can give up the room. The
// conversation reads like a chat: the Reviewer on the left, the team on the
// right, Internal notes in amber on the team's side, Activity entries as
// centred system lines. Under `lg` the three columns become three tabs.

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
import { ChevronRight, Lock } from "lucide-react";
import * as React from "react";
import {
  ActorAvatar,
  ActorTag,
  AttachmentList,
  buildTimeline,
  Composer,
  CopyFeedbackLink,
  DeliveryLine,
  FeedbackContent,
  formatWhen,
  INTERNAL_NOTE_CLASS_NAME,
  type TimelineItem,
} from "./prototype-conversation-parts.client";
import type { ProtoActivityEntry, ProtoComment } from "./prototype-store";
import {
  AssigneeControl,
  DueDateControl,
  LabelsControl,
  PriorityControl,
  StatusControl,
} from "./prototype-triage-controls.client";
import {
  usePrototypeFeedback,
  type PrototypeFeedback,
  type PrototypeVariantProps,
} from "./use-prototype-feedback";

type StreamBlock =
  | { kind: "comment"; comment: ProtoComment }
  | { kind: "changes"; entries: ProtoActivityEntry[] };

// Consecutive Activity entries become one foldable block.
function groupTimeline(timeline: TimelineItem[]): StreamBlock[] {
  const blocks: StreamBlock[] = [];
  for (const item of timeline) {
    const last = blocks.at(-1);
    if (item.kind === "comment") {
      blocks.push({ kind: "comment", comment: item.comment });
    } else if (last?.kind === "changes") {
      last.entries.push(item.entry);
    } else {
      blocks.push({ kind: "changes", entries: [item.entry] });
    }
  }
  return blocks;
}

// A column from `lg` up, a tab panel under it.
const PANE_CLASS_NAME = "min-h-0 max-lg:data-[state=inactive]:hidden";

export function VariantD({
  feedback,
  open,
  onOpenChange,
  chrome,
}: PrototypeVariantProps) {
  const data = usePrototypeFeedback(feedback);
  const blocks = groupTimeline(buildTimeline(data.proto));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-hidden sm:max-w-7xl">
        <SheetTitle className="sr-only">Feedback detail</SheetTitle>
        <SheetDescription className="sr-only">
          View and manage feedback details
        </SheetDescription>
        <div
          className={cn(
            "h-1 w-full shrink-0",
            getFeedbackStatusAppearance(data.proto.status).swatchClassName,
          )}
        />

        <Tabs
          defaultValue="conversation"
          className="min-h-0 flex-1 gap-0 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_15rem] lg:grid-rows-[minmax(0,1fr)]"
        >
          <TabsList className="mx-4 mt-3 mb-1 shrink-0 lg:hidden">
            <TabsTrigger value="feedback">Feedback</TabsTrigger>
            <TabsTrigger value="conversation">
              Conversation
              {data.proto.comments.length > 0 && (
                <span className="rounded-full bg-muted-foreground/15 px-1.5 text-[10px] tabular-nums">
                  {data.proto.comments.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="properties">Properties</TabsTrigger>
          </TabsList>

          <TabsContent
            forceMount
            value="feedback"
            className={cn(
              PANE_CLASS_NAME,
              "flex flex-col gap-4 overflow-y-auto p-5",
            )}
          >
            <p className="text-xs text-muted-foreground">
              Feedback from {data.reviewerName}
            </p>
            <FeedbackContent feedback={feedback} proto={data.proto} />
          </TabsContent>

          <TabsContent
            forceMount
            value="conversation"
            className={cn(PANE_CLASS_NAME, "flex flex-col lg:border-l")}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5">
              <h3 className="text-sm font-semibold">Conversation</h3>
              <CopyFeedbackLink />
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
              {data.proto.comments.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No comment yet.
                </p>
              )}
              {blocks.map((block) =>
                block.kind === "comment" ? (
                  <ChatBubble
                    key={block.comment.id}
                    comment={block.comment}
                    data={data}
                  />
                ) : (
                  <SystemLines
                    key={block.entries[0]?.id}
                    entries={block.entries}
                  />
                ),
              )}
            </div>

            <div className="shrink-0 border-t p-3">
              <Composer data={data} mode="split" />
            </div>
          </TabsContent>

          <TabsContent
            forceMount
            value="properties"
            className={cn(
              PANE_CLASS_NAME,
              "flex flex-col gap-5 overflow-y-auto bg-muted/30 p-5 lg:border-l lg:pt-12",
            )}
          >
            <RailProperty label="Status">
              <StatusControl data={data} />
            </RailProperty>
            <RailProperty label="Assignee">
              <AssigneeControl data={data} />
            </RailProperty>
            <RailProperty label="Priority">
              <PriorityControl data={data} />
            </RailProperty>
            <RailProperty label="Labels">
              <LabelsControl data={data} />
            </RailProperty>
            <RailProperty label="Due date">
              <DueDateControl data={data} />
            </RailProperty>

            <div className="h-px shrink-0 bg-border" />

            <RailProperty label="Reported by">
              <span className="text-sm">{data.reviewerName}</span>
            </RailProperty>
            <p className="text-xs text-muted-foreground">
              Trackers, page, environment and diagnostics keep their place here.
            </p>
          </TabsContent>
        </Tabs>
        {chrome}
      </SheetContent>
    </Sheet>
  );
}

type ChatBubbleProps = {
  comment: ProtoComment;
  data: PrototypeFeedback;
};

// The Reviewer speaks from the left, the team from the right. An Internal
// note sits on the team's side in amber, so it never reads as sent.
function ChatBubble({ comment, data }: ChatBubbleProps) {
  const isFromReviewer = comment.author.kind === "reviewer";
  const isInternal = comment.visibility === "internal";

  return (
    <div
      className={cn(
        "flex max-w-[88%] gap-2",
        isFromReviewer ? "self-start" : "flex-row-reverse self-end",
      )}
    >
      <ActorAvatar actor={comment.author} />
      <div
        className={cn(
          "flex min-w-0 flex-col gap-1",
          isFromReviewer ? "items-start" : "items-end",
        )}
      >
        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {comment.author.name}
          </span>
          <ActorTag actor={comment.author} />
          {formatWhen(comment.createdAt)}
          {comment.isEdited && ", edited"}
        </p>
        <div
          className={cn(
            "flex flex-col gap-2 rounded-2xl border px-3.5 py-2.5 text-sm",
            isFromReviewer && "rounded-tl-sm border-transparent bg-muted",
            !isFromReviewer &&
              !isInternal &&
              "rounded-tr-sm border-transparent bg-primary/10",
            isInternal && cn("rounded-tr-sm", INTERNAL_NOTE_CLASS_NAME),
          )}
        >
          {isInternal && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
              <Lock className="size-3" />
              Internal note
            </span>
          )}
          {comment.body && (
            <p className="whitespace-pre-wrap">{comment.body}</p>
          )}
          <AttachmentList attachments={comment.attachments} />
        </div>
        {!isInternal && !isFromReviewer && (
          <DeliveryLine comment={comment} channel={data.channel} />
        )}
      </div>
    </div>
  );
}

type SystemLinesProps = {
  entries: ProtoActivityEntry[];
};

function SystemLines({ entries }: SystemLinesProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [first] = entries;

  if (entries.length === 1 && first) return <SystemLine entry={first} />;

  const actors = [...new Set(entries.map((entry) => entry.actor.name))];

  return (
    <div className="flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronRight
          className={cn("size-3 transition-transform", isOpen && "rotate-90")}
        />
        {entries.length} changes by {actors.join(", ")}
      </button>
      {isOpen &&
        entries.map((entry) => <SystemLine key={entry.id} entry={entry} />)}
    </div>
  );
}

type SystemLineProps = {
  entry: ProtoActivityEntry;
};

function SystemLine({ entry }: SystemLineProps) {
  return (
    <p className="text-center text-xs text-muted-foreground">
      <span className="font-medium text-foreground">{entry.actor.name}</span>{" "}
      {entry.text}, {formatWhen(entry.createdAt)}
    </p>
  );
}

type RailPropertyProps = {
  label: string;
  children: React.ReactNode;
};

function RailProperty({ label, children }: RailPropertyProps) {
  return (
    <div className="flex min-w-0 shrink-0 flex-col gap-1.5">
      <h4 className="text-xs font-medium text-muted-foreground uppercase">
        {label}
      </h4>
      <div className="flex min-w-0 flex-col items-start gap-0.5">
        {children}
      </div>
    </div>
  );
}
