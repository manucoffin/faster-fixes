"use client";

// PROTOTYPE, throwaway: the small pieces the three variants share (a Comment,
// an Attachment, an Activity entry, the composer). Layout stays per variant.

import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { formatDistanceToNow } from "date-fns";
import {
  Bot,
  Check,
  Download,
  Eye,
  FileText,
  ImageIcon,
  Link2,
  Lock,
  Mail,
  MailX,
  MoreHorizontal,
  Paperclip,
  X,
} from "lucide-react";
import * as React from "react";
import { FeedbackTitleText } from "../../_components/feedback-title-text";
import { ScreenshotDialog } from "../feedback-panel/screenshot-dialog.client";
import {
  buildDraftAttachment,
  type ProtoActivityEntry,
  type ProtoActor,
  type ProtoAttachment,
  type ProtoComment,
  type ProtoFeedback,
  type ProtoVisibility,
  type ReviewerChannel,
} from "./prototype-store";
import type {
  PrototypeFeedback,
  PrototypeFeedbackItem,
} from "./use-prototype-feedback";

const MAX_ATTACHMENTS = 5;

// Amber is the one colour that says "the Reviewer never sees this".
export const INTERNAL_NOTE_CLASS_NAME =
  "border-amber-500/30 bg-amber-500/10 dark:bg-amber-500/5";

export function formatWhen(timestamp: number) {
  return formatDistanceToNow(new Date(timestamp), { addSuffix: true });
}

type ActorAvatarProps = {
  actor: ProtoActor;
};

export function ActorAvatar({ actor }: ActorAvatarProps) {
  return (
    <span
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
        actor.kind === "user" && "bg-primary/10 text-primary",
        actor.kind === "reviewer" && "border bg-background",
        actor.kind === "api" && "bg-muted text-muted-foreground",
      )}
    >
      {actor.kind === "api" ? (
        <Bot className="size-3.5" />
      ) : (
        actor.name.charAt(0).toUpperCase()
      )}
    </span>
  );
}

type ActorTagProps = {
  actor: ProtoActor;
};

export function ActorTag({ actor }: ActorTagProps) {
  if (actor.kind === "user") return null;
  return (
    <span className="rounded border px-1 text-[10px] font-medium text-muted-foreground uppercase">
      {actor.kind === "api" ? "API" : "Reviewer"}
    </span>
  );
}

type AttachmentListProps = {
  attachments: ProtoAttachment[];
  onRemove?: (id: string) => void;
};

// Images get a preview, every other type is a download.
export function AttachmentList({ attachments, onRemove }: AttachmentListProps) {
  if (attachments.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2">
      {attachments.map((attachment) => (
        <li
          key={attachment.id}
          className="flex max-w-full items-center gap-2 rounded-md border bg-background py-1 pr-2 pl-1 text-xs"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
            {attachment.isImage ? (
              <ImageIcon className="size-4" />
            ) : (
              <FileText className="size-4" />
            )}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-medium">{attachment.name}</span>
            <span className="text-muted-foreground">{attachment.size}</span>
          </span>
          {onRemove ? (
            <button
              type="button"
              aria-label={`Remove ${attachment.name}`}
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onRemove(attachment.id)}
            >
              <X className="size-3.5" />
            </button>
          ) : (
            <Download className="size-3.5 shrink-0 text-muted-foreground" />
          )}
        </li>
      ))}
    </ul>
  );
}

type FeedbackContentProps = {
  feedback: PrototypeFeedbackItem;
  proto: ProtoFeedback;
  // Off where the variant already shows the Description in its header.
  hasTitle?: boolean;
};

// The Feedback as the Reviewer submitted it: Description, their Attachments,
// the Screenshot. Recording, transcript and element context stay as today.
export function FeedbackContent({
  feedback,
  proto,
  hasTitle = true,
}: FeedbackContentProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {hasTitle && (
        <FeedbackTitleText
          className="text-lg leading-snug font-semibold whitespace-pre-wrap"
          text={feedback.comment}
          source={feedback.titleSource}
        />
      )}
      <AttachmentList attachments={proto.attachments} />
      {feedback.screenshotUrl && (
        <ScreenshotDialog src={feedback.screenshotUrl} overlay={null} />
      )}
      <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
        Recording, transcript and element context keep their place here.
      </p>
    </div>
  );
}

type ReplyNoticeProps = {
  reviewerName: string;
  channel: ReviewerChannel;
};

// Said before sending: whether the Reviewer gets an email, or why not.
export function ReplyNotice({ reviewerName, channel }: ReplyNoticeProps) {
  const messages: Record<ReviewerChannel, string> = {
    email: `${reviewerName} will be emailed in about 10 minutes.`,
    no_address: `${reviewerName} has no email address. The Reply shows on their Feedback page only.`,
    stopped: `${reviewerName} stopped emails. The Reply shows on their Feedback page only.`,
    project_off:
      "Reply emails are off for this Project. The Reply shows on the Feedback page only.",
    no_channel: `${reviewerName} has no way to read a Reply yet (imported Feedback). The Reply is kept.`,
  };
  const Icon = channel === "email" ? Mail : MailX;

  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <Icon className="mt-0.5 size-3.5 shrink-0" />
      {messages[channel]}
    </p>
  );
}

type CopyFeedbackLinkProps = {
  className?: string;
};

export function CopyFeedbackLink({ className }: CopyFeedbackLinkProps) {
  const [isCopied, setIsCopied] = React.useState(false);

  return (
    <Button
      variant="outline"
      size="sm"
      className={className}
      onClick={() => {
        setIsCopied(true);
        window.setTimeout(() => setIsCopied(false), 1500);
      }}
    >
      {isCopied ? (
        <Check className="size-3.5" />
      ) : (
        <Link2 className="size-3.5" />
      )}
      {isCopied ? "Copied" : "Copy Feedback link"}
    </Button>
  );
}

type CommentCardProps = {
  comment: ProtoComment;
  data: PrototypeFeedback;
  // Off where the place already says which kind it is (variant B).
  hasVisibilityTag?: boolean;
};

export function CommentCard({
  comment,
  data,
  hasVisibilityTag = true,
}: CommentCardProps) {
  const isInternal = comment.visibility === "internal";
  const isFromTeam = comment.author.kind !== "reviewer";
  const isMine =
    comment.author.kind === "user" && comment.author.name === data.me.name;

  return (
    <article
      className={cn(
        "group/comment flex flex-col gap-2 rounded-md border p-3",
        isInternal ? INTERNAL_NOTE_CLASS_NAME : "bg-background",
      )}
    >
      <header className="flex items-center gap-2 text-xs">
        <ActorAvatar actor={comment.author} />
        <span className="truncate text-sm font-medium">
          {comment.author.name}
        </span>
        <ActorTag actor={comment.author} />
        {hasVisibilityTag && (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            {isInternal ? (
              <Lock className="size-3" />
            ) : (
              <Eye className="size-3" />
            )}
            {isInternal ? "Internal note" : "Reply"}
          </span>
        )}
        <span className="ml-auto shrink-0 text-muted-foreground">
          {formatWhen(comment.createdAt)}
          {comment.isEdited && ", edited"}
        </span>
        {isFromTeam && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Comment actions"
                className="text-muted-foreground opacity-0 group-hover/comment:opacity-100 hover:text-foreground data-[state=open]:opacity-100"
              >
                <MoreHorizontal className="size-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isMine && <DropdownMenuItem>Edit</DropdownMenuItem>}
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => data.removeComment(comment.id)}
              >
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>
      {comment.body && (
        <p className="text-sm whitespace-pre-wrap">{comment.body}</p>
      )}
      <AttachmentList attachments={comment.attachments} />
      {!isInternal && isFromTeam && (
        <DeliveryLine comment={comment} channel={data.channel} />
      )}
    </article>
  );
}

type DeliveryLineProps = {
  comment: ProtoComment;
  channel: ReviewerChannel;
};

// `notified_at` of the Comment, read back to the team.
export function DeliveryLine({ comment, channel }: DeliveryLineProps) {
  if (comment.notifiedAt !== null) {
    return (
      <p className="flex items-center gap-1 text-xs text-muted-foreground">
        <Mail className="size-3" />
        Emailed {formatWhen(comment.notifiedAt)}
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1 text-xs text-muted-foreground">
      {channel === "email" ? (
        <Mail className="size-3" />
      ) : (
        <MailX className="size-3" />
      )}
      {channel === "email" ? "Email pending" : "Not emailed"}
    </p>
  );
}

type ActivityLineProps = {
  entry: ProtoActivityEntry;
};

export function ActivityLine({ entry }: ActivityLineProps) {
  return (
    <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
      <span className="size-1.5 shrink-0 rounded-full bg-border" />
      <span className="min-w-0 truncate">
        <span className="font-medium text-foreground">{entry.actor.name}</span>{" "}
        {entry.text}
      </span>
      <span className="ml-auto shrink-0">{formatWhen(entry.createdAt)}</span>
    </p>
  );
}

export type TimelineItem =
  | { kind: "comment"; at: number; comment: ProtoComment }
  | { kind: "activity"; at: number; entry: ProtoActivityEntry };

export function buildTimeline(proto: ProtoFeedback): TimelineItem[] {
  return [
    ...proto.comments.map(
      (comment): TimelineItem => ({
        kind: "comment",
        at: comment.createdAt,
        comment,
      }),
    ),
    ...proto.activity.map(
      (entry): TimelineItem => ({
        kind: "activity",
        at: entry.createdAt,
        entry,
      }),
    ),
  ].sort((a, b) => a.at - b.at);
}

type ComposerProps = {
  data: PrototypeFeedback;
  /**
   * How the visibility is chosen: a `toggle` above the field, fixed by the
   * place the composer sits in (`internal`, `reviewer`), or `split` into two
   * submit buttons.
   */
  mode: "toggle" | "internal" | "reviewer" | "split";
  className?: string;
};

export function Composer({ data, mode, className }: ComposerProps) {
  const [body, setBody] = React.useState("");
  const [toggled, setToggled] = React.useState<ProtoVisibility>("internal");
  const [attachments, setAttachments] = React.useState<ProtoAttachment[]>([]);

  const fixed: ProtoVisibility | null = mode === "split" ? null : toggled;
  const visibility = mode === "internal" || mode === "reviewer" ? mode : fixed;
  // An empty body is allowed when the Comment carries an Attachment.
  const isEmpty = body.trim().length === 0 && attachments.length === 0;

  function submit(as: ProtoVisibility) {
    if (isEmpty) return;
    data.postComment(as, body.trim(), attachments);
    setBody("");
    setAttachments([]);
  }

  const placeholders: Record<string, string> = {
    internal: `Add a note for your team. ${data.reviewerName} never sees it.`,
    reviewer: `Write a reply to ${data.reviewerName}.`,
    split: "Write a note for your team, or a reply.",
  };

  return (
    <div className={cn("rounded-md bg-background", className)}>
      <div
        className={cn(
          "flex flex-col gap-2 rounded-md border p-2",
          visibility === "internal" && INTERNAL_NOTE_CLASS_NAME,
        )}
      >
        {mode === "toggle" && (
          <div className="flex gap-1 rounded-md bg-muted p-0.5 text-xs font-medium">
            <VisibilityTab
              isActive={toggled === "internal"}
              onClick={() => setToggled("internal")}
            >
              <Lock className="size-3" />
              Internal note
            </VisibilityTab>
            <VisibilityTab
              isActive={toggled === "reviewer"}
              onClick={() => setToggled("reviewer")}
            >
              <Eye className="size-3" />
              Reply to {data.reviewerName}
            </VisibilityTab>
          </div>
        )}

        <Textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={placeholders[visibility ?? "split"]}
          className="min-h-16 resize-none border-0 bg-transparent px-1 shadow-none focus-visible:ring-0 dark:bg-transparent"
        />

        <AttachmentList
          attachments={attachments}
          onRemove={(id) =>
            setAttachments((current) => current.filter((a) => a.id !== id))
          }
        />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={attachments.length >= MAX_ATTACHMENTS}
            title="Images, PDF, text and Office files, 25 MB each, up to 5."
            onClick={() =>
              setAttachments((current) => [
                ...current,
                buildDraftAttachment(current.length),
              ])
            }
          >
            <Paperclip className="size-3.5" />
            Attach
            {attachments.length > 0 &&
              ` (${attachments.length}/${MAX_ATTACHMENTS})`}
          </Button>

          <div className="ml-auto flex items-center gap-2">
            {mode === "split" ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isEmpty}
                  onClick={() => submit("internal")}
                >
                  <Lock className="size-3.5" />
                  Add internal note
                </Button>
                <Button
                  size="sm"
                  disabled={isEmpty}
                  onClick={() => submit("reviewer")}
                >
                  Reply to {data.reviewerName}
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                variant={visibility === "internal" ? "secondary" : "default"}
                disabled={isEmpty}
                onClick={() => submit(visibility ?? "internal")}
              >
                {visibility === "internal" ? "Add note" : "Send reply"}
              </Button>
            )}
          </div>
        </div>

        {visibility !== "internal" && (
          <ReplyNotice
            reviewerName={data.reviewerName}
            channel={data.channel}
          />
        )}
      </div>
    </div>
  );
}

type VisibilityTabProps = {
  isActive: boolean;
  onClick: () => void;
  children: React.ReactNode;
};

function VisibilityTab({ isActive, onClick, children }: VisibilityTabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1",
        isActive
          ? "bg-background shadow-sm"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
