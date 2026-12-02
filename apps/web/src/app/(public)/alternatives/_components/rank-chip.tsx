import { cn } from "@workspace/ui/lib/utils";

type RankChipProps = {
  rank: number;
  highlight?: boolean;
  className?: string;
};

// The tool's place on the list, repeated in the shortlist, the table, the picker and the review.
export function RankChip({ rank, highlight, className }: RankChipProps) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-medium tabular-nums",
        highlight
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground",
        className,
      )}
    >
      {rank}
    </span>
  );
}
