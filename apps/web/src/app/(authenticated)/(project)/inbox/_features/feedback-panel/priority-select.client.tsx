"use client";

import { useFeedbackMutations } from "@/app/(authenticated)/(project)/inbox/_features/feedback-mutations/use-feedback-mutations";
import {
  FEEDBACK_PRIORITIES,
  type FeedbackPriority,
} from "@/app/_domains/feedback";
import { getFeedbackPriorityLabel } from "@/app/_domains/feedback/_helpers/feedback-priority";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Minus } from "lucide-react";
import { PriorityIcon } from "../../_components/priority-icon";

// The Select needs a string for "no Priority".
const NO_PRIORITY = "none";

type PrioritySelectProps = {
  feedbackId: string;
  value: FeedbackPriority | null;
};

export function PrioritySelect({ feedbackId, value }: PrioritySelectProps) {
  const { updatePriority } = useFeedbackMutations();

  return (
    <Select
      value={value ?? NO_PRIORITY}
      onValueChange={(next) =>
        updatePriority(
          feedbackId,
          next === NO_PRIORITY ? null : (next as FeedbackPriority),
        )
      }
    >
      <SelectTrigger className="w-full" aria-label="Priority">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_PRIORITY}>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Minus aria-hidden className="size-4 shrink-0" />
            No priority
          </div>
        </SelectItem>
        {FEEDBACK_PRIORITIES.map((priority) => (
          <SelectItem key={priority} value={priority}>
            <div className="flex items-center gap-2">
              <PriorityIcon priority={priority} />
              {getFeedbackPriorityLabel(priority)}
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
