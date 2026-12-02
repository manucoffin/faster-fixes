import { cn } from "@workspace/ui/lib/utils";
import { ArrowDownIcon } from "lucide-react";
import { RankChip } from "../_components/rank-chip";
import type {
  AlternativePick,
  AlternativeTool,
} from "../_types/alternative-tool";

type AlternativesPickerProps = {
  picks: AlternativePick[];
  tools: AlternativeTool[];
};

// "Which alternative is right for you": one card per need, linking to the review.
export function AlternativesPicker({ picks, tools }: AlternativesPickerProps) {
  const rankedById = new Map(
    tools.map((tool, index) => [tool.id, { tool, rank: index + 1 }]),
  );

  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {picks.map((pick) => {
        const ranked = rankedById.get(pick.toolId);

        return (
          <li key={pick.need}>
            <a
              href={`#${pick.toolId}`}
              className={cn(
                "group flex h-full flex-col rounded-xl border bg-background p-6 transition-colors hover:border-foreground",
                ranked?.tool.highlight && "border-primary/40",
              )}
            >
              <span className="text-lg leading-snug font-medium tracking-tight text-balance">
                {pick.need}
              </span>
              <span className="mt-2 leading-relaxed text-pretty text-muted-foreground">
                {pick.reason}
              </span>
              <span className="mt-auto flex items-center gap-3 border-t pt-4 text-sm font-medium">
                {ranked && (
                  <RankChip
                    rank={ranked.rank}
                    highlight={ranked.tool.highlight}
                  />
                )}
                {ranked?.tool.name}
                <ArrowDownIcon
                  aria-hidden
                  className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-y-0.5"
                />
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
