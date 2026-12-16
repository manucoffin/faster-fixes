import { getFeedbackPriorityLabel } from "@/app/_domains/feedback/_helpers/feedback-priority";
import { getLabelColorAppearance } from "@/app/_domains/feedback/_components/label-color-appearance";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { PriorityIcon } from "../../_components/priority-icon";
import {
  describeCardDueDate,
  splitCardLabels,
} from "../../_helpers/board-card-triage";
import type { ListFeedbackOutput } from "../../_services/list-feedback";

type FeedbackItem = ListFeedbackOutput[number];

type CardTriageHeadProps = {
  feedback: Pick<FeedbackItem, "priority" | "dueDate" | "status">;
  today: string;
};

/** The Priority and the due date above the title; nothing when neither is set. */
export function CardTriageHead({ feedback, today }: CardTriageHeadProps) {
  const { priority } = feedback;
  const due = describeCardDueDate(feedback, today);
  if (priority === null && due === null) return null;

  return (
    <div className="mb-1.5 flex items-center gap-2 text-xs">
      {priority !== null && (
        <span
          className={cn(
            "inline-flex items-center gap-1 font-medium",
            priority === "urgent"
              ? "text-orange-600 dark:text-orange-400"
              : "text-foreground/70",
          )}
        >
          <PriorityIcon priority={priority} className="size-3.5" />
          {getFeedbackPriorityLabel(priority)}
        </span>
      )}
      {due !== null && (
        <span
          className={cn(
            "ml-auto shrink-0",
            due.isOverdue
              ? "font-medium text-destructive"
              : "text-muted-foreground",
          )}
        >
          {due.text}
        </span>
      )}
    </div>
  );
}

type CardLabelsProps = {
  labels: FeedbackItem["labels"];
};

/** The Labels as tinted pills, four at most, then "+N" naming the others. */
export function CardLabels({ labels }: CardLabelsProps) {
  if (labels.length === 0) return null;
  const { shown, hidden } = splitCardLabels(labels);
  const hiddenNames = hidden.map((label) => label.name).join(", ");

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1">
      {shown.map((label) => (
        <span
          key={label.id}
          className={cn(
            "inline-flex max-w-32 items-center rounded-full px-2 py-px text-[11px] font-medium",
            getLabelColorAppearance(label.color).pillClassName,
          )}
        >
          <span className="truncate">{label.name}</span>
        </span>
      ))}
      {hidden.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              role="img"
              aria-label={`${hidden.length} more labels: ${hiddenNames}`}
              className="inline-flex items-center rounded-full bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground tabular-nums"
            >
              +{hidden.length}
            </span>
          </TooltipTrigger>
          <TooltipContent>{hiddenNames}</TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
