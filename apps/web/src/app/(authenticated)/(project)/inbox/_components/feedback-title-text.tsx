import type { FeedbackTitleOrigin } from "@/app/_domains/feedback";
import { cn } from "@workspace/ui/lib/utils";

type FeedbackTitleTextProps = {
  text: string;
  source: FeedbackTitleOrigin;
  className?: string;
};

/**
 * A Feedback's title as the inbox shows it: a written note as is, a first
 * sentence said in typographic quotes, a fallback label muted.
 */
export function FeedbackTitleText({
  text,
  source,
  className,
}: FeedbackTitleTextProps) {
  return (
    <p className={cn(className, source === "label" && "text-muted-foreground")}>
      {source === "firstSentence" ? `“${text}”` : text}
    </p>
  );
}
