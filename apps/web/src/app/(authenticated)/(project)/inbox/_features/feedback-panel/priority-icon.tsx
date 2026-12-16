import type { FeedbackPriority } from "@/app/_domains/feedback";
import { cn } from "@workspace/ui/lib/utils";
import { CircleAlert } from "lucide-react";

// How many of the three bars a level fills.
const FILLED_BARS: Record<Exclude<FeedbackPriority, "urgent">, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

type PriorityIconProps = {
  priority: FeedbackPriority;
  className?: string;
};

/**
 * The glyph of a Priority, told apart without reading: Urgent is an alert in
 * orange, the only coloured level; High, Medium and Low fill three, two or
 * one of three bars, the others ghosted.
 */
export function PriorityIcon({ priority, className }: PriorityIconProps) {
  if (priority === "urgent") {
    return (
      <CircleAlert
        aria-hidden
        className={cn("size-4 shrink-0 text-orange-500", className)}
      />
    );
  }
  const filled = FILLED_BARS[priority];
  return (
    <svg
      aria-hidden
      viewBox="0 0 16 16"
      className={cn("size-4 shrink-0 text-foreground", className)}
    >
      {[0, 1, 2].map((bar) => (
        <rect
          key={bar}
          x={2 + bar * 5}
          y={10 - bar * 3}
          width={3}
          height={4 + bar * 3}
          rx={1}
          fill="currentColor"
          opacity={bar < filled ? 1 : 0.25}
        />
      ))}
    </svg>
  );
}
