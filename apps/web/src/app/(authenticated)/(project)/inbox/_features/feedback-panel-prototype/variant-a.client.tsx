"use client";

// PROTOTYPE, throwaway. Variant A, "One timeline": today's sheet and rail. The
// Comments and the Activity entries run as one chronological stream under the
// Feedback, and one composer chooses its visibility with a toggle. The triage
// fields join the rail.

import { getFeedbackStatusAppearance } from "@/app/_domains/feedback/_components/feedback-status-appearance";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import { Switch } from "@workspace/ui/components/switch";
import { cn } from "@workspace/ui/lib/utils";
import * as React from "react";
import {
  ActivityLine,
  buildTimeline,
  CommentCard,
  Composer,
  CopyFeedbackLink,
  FeedbackContent,
} from "./prototype-conversation-parts.client";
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

export function VariantA({
  feedback,
  open,
  onOpenChange,
  chrome,
}: PrototypeVariantProps) {
  const data = usePrototypeFeedback(feedback);
  const [isCommentsOnly, setIsCommentsOnly] = React.useState(false);
  const timeline = buildTimeline(data.proto).filter(
    (item) => !isCommentsOnly || item.kind === "comment",
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto sm:max-w-3xl">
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

        <div className="grid min-h-full md:grid-cols-[1fr_15rem]">
          <div className="flex min-w-0 flex-col gap-5 p-5 pr-12 md:pr-5">
            <FeedbackContent feedback={feedback} proto={data.proto} />

            <section className="flex flex-col gap-3">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="text-sm font-semibold">Activity</h3>
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  Comments only
                  <Switch
                    checked={isCommentsOnly}
                    onCheckedChange={setIsCommentsOnly}
                  />
                </label>
              </div>

              {timeline.length === 0 && (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  No comment yet.
                </p>
              )}
              {timeline.map((item) =>
                item.kind === "comment" ? (
                  <CommentCard
                    key={item.comment.id}
                    comment={item.comment}
                    data={data}
                  />
                ) : (
                  <ActivityLine key={item.entry.id} entry={item.entry} />
                ),
              )}
            </section>

            <Composer
              data={data}
              mode="toggle"
              className="sticky bottom-4 shadow-md"
            />
          </div>

          <aside className="flex flex-col gap-5 border-t bg-muted/30 p-5 md:border-t-0 md:border-l md:pt-12">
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

            <div className="h-px bg-border" />

            <RailProperty label="Reported by">
              <span className="text-sm">{data.reviewerName}</span>
              <CopyFeedbackLink className="mt-1" />
            </RailProperty>
            <p className="text-xs text-muted-foreground">
              Trackers, page, environment and diagnostics keep their place here.
            </p>
          </aside>
        </div>
        {chrome}
      </SheetContent>
    </Sheet>
  );
}

type RailPropertyProps = {
  label: string;
  children: React.ReactNode;
};

function RailProperty({ label, children }: RailPropertyProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <h4 className="text-xs font-medium text-muted-foreground uppercase">
        {label}
      </h4>
      <div className="flex min-w-0 flex-col items-start gap-0.5">
        {children}
      </div>
    </div>
  );
}
