import { Checkbox } from "@workspace/ui/components/checkbox";
import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

type FilterSectionProps = {
  title: string;
  className?: string;
  children: React.ReactNode;
};

/** A titled group of the filter popover. */
export function FilterSection({
  title,
  className,
  children,
}: FilterSectionProps) {
  return (
    <div
      role="group"
      aria-label={title}
      className={cn("flex min-w-0 flex-col gap-0.5 px-3 py-2.5", className)}
    >
      <p
        aria-hidden
        className="mb-1 px-1 text-xs font-medium text-muted-foreground"
      >
        {title}
      </p>
      {children}
    </div>
  );
}

type OptionRowProps = {
  isChecked: boolean;
  onToggle: () => void;
  /** A control at the end of the row, outside the label that toggles it. */
  action?: React.ReactNode;
  children: React.ReactNode;
};

/** One choice of the filter popover. */
export function OptionRow({
  isChecked,
  onToggle,
  action,
  children,
}: OptionRowProps) {
  return (
    <div className="flex min-w-0 items-center rounded hover:bg-accent">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-1 py-1 text-sm">
        <Checkbox checked={isChecked} onCheckedChange={onToggle} />
        {children}
      </label>
      {action}
    </div>
  );
}
