"use client";

// PROTOTYPE, throwaway. Variant B, "Two channels in tabs": no rail. The triage
// fields are chips under the Description, and the sheet splits into tabs. The
// Conversation tab holds the Replies only, drawn as the Reviewer reads them;
// the Notes tab holds the Internal notes. The place decides the visibility,
// so no composer ever asks.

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
import { Eye, Lock } from "lucide-react";
import { FeedbackTitleText } from "../../_components/feedback-title-text";
import {
  ActivityLine,
  ActorTag,
  AttachmentList,
  CommentCard,
  Composer,
  CopyFeedbackLink,
  DeliveryLine,
  FeedbackContent,
  formatWhen,
} from "./prototype-conversation-parts.client";
import type { ProtoComment } from "./prototype-store";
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

export function VariantB({
  feedback,
  open,
  onOpenChange,
  chrome,
}: PrototypeVariantProps) {
  const data = usePrototypeFeedback(feedback);
  const replies = data.proto.comments.filter(
    (c) => c.visibility === "reviewer",
  );
  const notes = data.proto.comments.filter((c) => c.visibility === "internal");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 overflow-y-auto sm:max-w-2xl">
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

        <header className="flex flex-col gap-3 border-b p-5 pr-12">
          <p className="text-xs text-muted-foreground">
            Feedback from {data.reviewerName}
          </p>
          <FeedbackTitleText
            className="line-clamp-3 text-lg leading-snug font-semibold"
            text={feedback.comment}
            source={feedback.titleSource}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusControl data={data} />
            <PriorityControl data={data} appearance="chip" />
            <AssigneeControl data={data} appearance="chip" />
            <DueDateControl data={data} appearance="chip" />
          </div>
          <LabelsControl data={data} />
        </header>

        <Tabs defaultValue="conversation" className="flex-1 gap-0">
          <TabsList className="mx-5 mt-4">
            <TabsTrigger value="feedback">Feedback</TabsTrigger>
            <TabsTrigger value="conversation">
              <Eye className="size-3.5" />
              Conversation
              <TabCount count={replies.length} />
            </TabsTrigger>
            <TabsTrigger value="notes">
              <Lock className="size-3.5" />
              Notes
              <TabCount count={notes.length} />
            </TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="feedback" className="p-5">
            <FeedbackContent
              feedback={feedback}
              proto={data.proto}
              hasTitle={false}
            />
          </TabsContent>

          <TabsContent value="conversation" className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              <span>
                {data.reviewerName} reads this conversation on the Feedback
                page.
              </span>
              <CopyFeedbackLink />
            </div>

            {replies.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No reply yet. {data.reviewerName} sees nothing but their own
                Feedback.
              </p>
            )}
            {replies.map((reply) => (
              <ReplyBubble key={reply.id} reply={reply} data={data} />
            ))}

            <Composer data={data} mode="reviewer" />
          </TabsContent>

          <TabsContent value="notes" className="flex flex-col gap-3 p-5">
            <p className="text-xs text-muted-foreground">
              Internal notes stay with your team and its API tokens.{" "}
              {data.reviewerName} never sees them.
            </p>
            {notes.map((note) => (
              <CommentCard
                key={note.id}
                comment={note}
                data={data}
                hasVisibilityTag={false}
              />
            ))}
            <Composer data={data} mode="internal" />
          </TabsContent>

          <TabsContent value="activity" className="flex flex-col gap-3 p-5">
            {data.proto.activity.map((entry) => (
              <ActivityLine key={entry.id} entry={entry} />
            ))}
          </TabsContent>
        </Tabs>
        {chrome}
      </SheetContent>
    </Sheet>
  );
}

type TabCountProps = {
  count: number;
};

function TabCount({ count }: TabCountProps) {
  if (count === 0) return null;
  return (
    <span className="rounded-full bg-muted-foreground/15 px-1.5 text-[10px] tabular-nums">
      {count}
    </span>
  );
}

type ReplyBubbleProps = {
  reply: ProtoComment;
  data: PrototypeFeedback;
};

// The Reviewer on the left, the team on the right, like a chat.
function ReplyBubble({ reply, data }: ReplyBubbleProps) {
  const isFromReviewer = reply.author.kind === "reviewer";

  return (
    <div
      className={cn(
        "flex max-w-[85%] flex-col gap-1",
        isFromReviewer ? "items-start self-start" : "items-end self-end",
      )}
    >
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{reply.author.name}</span>
        <ActorTag actor={reply.author} />
        {formatWhen(reply.createdAt)}
        {reply.isEdited && ", edited"}
      </p>
      <div
        className={cn(
          "flex flex-col gap-2 rounded-2xl px-3.5 py-2.5 text-sm",
          isFromReviewer
            ? "rounded-tl-sm bg-muted"
            : "rounded-tr-sm bg-primary/10",
        )}
      >
        {reply.body && <p className="whitespace-pre-wrap">{reply.body}</p>}
        <AttachmentList attachments={reply.attachments} />
      </div>
      {!isFromReviewer && (
        <DeliveryLine comment={reply} channel={data.channel} />
      )}
    </div>
  );
}
