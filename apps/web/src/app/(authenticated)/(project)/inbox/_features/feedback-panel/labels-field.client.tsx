"use client";

import { useFeedbackMutations } from "@/app/(authenticated)/(project)/inbox/_features/feedback-mutations/use-feedback-mutations";
import { LabelDot } from "@/app/_domains/feedback/_components/label-dot";
import { X } from "lucide-react";
import { LabelPicker } from "./label-picker.client";

type FeedbackLabel = { id: string; name: string; color: string };

type LabelsFieldProps = {
  feedbackId: string;
  value: FeedbackLabel[];
};

/** The Labels of a Feedback as removable chips, then the list that adds one. */
export function LabelsField({ feedbackId, value }: LabelsFieldProps) {
  const { updateLabels } = useFeedbackMutations();
  const selectedIds = value.map((label) => label.id);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value.map((label) => (
        <span
          key={label.id}
          className="inline-flex max-w-full items-center gap-1.5 rounded-md border py-0.5 pr-1 pl-2 text-xs"
        >
          <LabelDot color={label.color} className="size-2" />
          <span className="truncate">{label.name}</span>
          <button
            type="button"
            aria-label={`Remove the label ${label.name}`}
            className="rounded-sm text-muted-foreground transition-colors hover:text-foreground"
            onClick={() =>
              updateLabels(
                feedbackId,
                selectedIds.filter((id) => id !== label.id),
              )
            }
          >
            <X aria-hidden className="size-3" />
          </button>
        </span>
      ))}
      <LabelPicker
        selectedIds={selectedIds}
        onChange={(labelIds) => updateLabels(feedbackId, labelIds)}
      />
    </div>
  );
}
