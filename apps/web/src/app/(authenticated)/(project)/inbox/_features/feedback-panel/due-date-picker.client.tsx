"use client";

import { useFeedbackMutations } from "@/app/(authenticated)/(project)/inbox/_features/feedback-mutations/use-feedback-mutations";
import { isFeedbackOverdue } from "@/app/_domains/feedback";
import {
  formatDueDate,
  toLocalCalendarDay,
  toLocalMidnight,
} from "@/app/_domains/feedback/_helpers/feedback-due-date";
import { Button } from "@workspace/ui/components/button";
import { Calendar } from "@workspace/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { cn } from "@workspace/ui/lib/utils";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";

type DueDatePickerProps = {
  feedbackId: string;
  status: string;
  /** A calendar day as `YYYY-MM-DD`, never an instant. */
  value: string | null;
};

export function DueDatePicker({
  feedbackId,
  status,
  value,
}: DueDatePickerProps) {
  const { updateDueDate } = useFeedbackMutations();
  const [open, setOpen] = useState(false);
  // Today on the calendar of the person looking.
  const overdue = isFeedbackOverdue(
    { dueDate: value, status },
    toLocalCalendarDay(new Date()),
  );

  const change = (next: string | null) => {
    setOpen(false);
    if (next !== value) updateDueDate(feedbackId, next);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label="Due date"
          className={cn(
            "w-full justify-start font-normal",
            !value && "text-muted-foreground",
            overdue && "text-destructive",
          )}
        >
          <CalendarIcon aria-hidden className="size-4 shrink-0" />
          {value ? formatDueDate(value) : "No due date"}
          {overdue && (
            <span className="ml-auto text-xs font-medium">Overdue</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value ? toLocalMidnight(value) : undefined}
          defaultMonth={value ? toLocalMidnight(value) : undefined}
          // The picker hands back local midnight: read its calendar day as
          // is, so the date never shifts with the browser's time zone.
          onSelect={(date) => date && change(toLocalCalendarDay(date))}
          autoFocus
        />
        {value && (
          <div className="border-t p-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => change(null)}
            >
              Remove due date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
