"use client";

// PROTOTYPE, throwaway. Variant C, "Conversation beside the Feedback": a wide
// sheet with a property bar across the top, the Feedback on the left and the
// conversation as its own column on the right, each scrolling alone. Activity
// entries fold into one line between Comments. The composer never leaves the
// screen and has no mode: two buttons, one per visibility.

import { getFeedbackStatusAppearance } from "@/app/_domains/feedback/_components/feedback-status-appearance";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { cn } from "@workspace/ui/lib/utils";
import { ChevronRight } from "lucide-react";
import * as React from "react";
import {
  ActivityLine,
  buildTimeline,
  CommentCard,
  Composer,
  CopyFeedbackLink,
  FeedbackContent,
  type TimelineItem,
} from "./prototype-conversation-parts.client";
import type { ProtoActivityEntry } from "./prototype-store";
import {
  AssigneeControl,
  DueDateControl,
  LabelsControl,
  PriorityControl,
  StatusControl,
} from "./prototype-triage-controls.client";
import {
  usePrototypeFeedback,
  type PrototypeVariantProps,
} from "./use-prototype-feedback";

type StreamBlock =
  | { kind: "comment"; item: Extract<TimelineItem, { kind: "comment" }> }
  | { kind: "changes"; entries: ProtoActivityEntry[] };

// Consecutive Activity entries become one foldable block.
function groupTimeline(timeline: TimelineItem[]): StreamBlock[] {
  const blocks: StreamBlock[] = [];
  for (const item of timeline) {
    const last = blocks.at(-1);
    if (item.kind === "comment") {
      blocks.push({ kind: "comment", item });
    } else if (last?.kind === "changes") {
      last.entries.push(item.entry);
    } else {
      blocks.push({ kind: "changes", entries: [item.entry] });
    }
  }
  return blocks;
}

export function VariantC({
  feedback,
  open,
  onOpenChange,
  chrome,
}: PrototypeVariantProps) {
  const data = usePrototypeFeedback(feedback);
  const blocks = groupTimeline(buildTimeline(data.proto));

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-hidden sm:max-w-6xl">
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

        <div className="flex shrink-0 flex-wrap items-end gap-x-6 gap-y-3 border-b bg-muted/30 px-5 py-3 pr-12">
          <BarProperty label="Status">
            <StatusControl data={data} />
          </BarProperty>
          <BarProperty label="Assignee" className="w-44">
            <AssigneeControl data={data} />
          </BarProperty>
          <BarProperty label="Priority" className="w-36">
            <PriorityControl data={data} />
          </BarProperty>
          <BarProperty label="Due date" className="w-52">
            <DueDateControl data={data} />
          </BarProperty>
          <BarProperty label="Labels" className="min-w-40 flex-1">
            <div className="flex min-h-9 items-center">
              <LabelsControl data={data} />
            </div>
          </BarProperty>
        </div>

        <div className="grid min-h-0 flex-1 md:grid-cols-[1fr_27rem]">
          <div className="flex min-w-0 flex-col gap-4 overflow-y-auto p-5">
            <p className="text-xs text-muted-foreground">
              Feedback from {data.reviewerName}
            </p>
            <FeedbackContent feedback={feedback} proto={data.proto} />
          </div>

          <div className="flex min-h-0 flex-col border-t md:border-t-0 md:border-l">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5">
              <h3 className="text-sm font-semibold">Conversation</h3>
              <CopyFeedbackLink />
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
              {data.proto.comments.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No comment yet.
                </p>
              )}
              {blocks.map((block) =>
                block.kind === "comment" ? (
                  <CommentCard
                    key={block.item.comment.id}
                    comment={block.item.comment}
                    data={data}
                  />
                ) : (
                  <ChangesBlock
                    key={block.entries[0]?.id}
                    entries={block.entries}
                  />
                ),
              )}
            </div>

            <div className="shrink-0 border-t p-3">
              <Composer data={data} mode="split" />
            </div>
          </div>
        </div>
        {chrome}
      </SheetContent>
    </Sheet>
  );
}

type ChangesBlockProps = {
  entries: ProtoActivityEntry[];
};

function ChangesBlock({ entries }: ChangesBlockProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [first] = entries;

  if (entries.length === 1 && first) return <ActivityLine entry={first} />;

  const actors = [...new Set(entries.map((entry) => entry.actor.name))];

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronRight
          className={cn("size-3 transition-transform", isOpen && "rotate-90")}
        />
        {entries.length} changes by {actors.join(", ")}
      </button>
      {isOpen &&
        entries.map((entry) => <ActivityLine key={entry.id} entry={entry} />)}
    </div>
  );
}

type BarPropertyProps = {
  label: string;
  className?: string;
  children: React.ReactNode;
};

function BarProperty({ label, className, children }: BarPropertyProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <h4 className="text-[10px] font-medium text-muted-foreground uppercase">
        {label}
      </h4>
      {children}
    </div>
  );
}
