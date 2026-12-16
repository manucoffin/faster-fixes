import { cn } from "@workspace/ui/lib/utils";

import { getLabelColorAppearance } from "./label-color-appearance";

type LabelDotProps = {
  color: string;
  className?: string;
};

/** The coloured dot that stands for a Label's colour beside its name. */
export function LabelDot({ color, className }: LabelDotProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2.5 shrink-0 rounded-full",
        getLabelColorAppearance(color).dotClassName,
        className,
      )}
    />
  );
}
