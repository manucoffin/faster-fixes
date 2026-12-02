import { ArrowDownIcon } from "lucide-react";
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
  const nameById = new Map(tools.map((tool) => [tool.id, tool.name]));

  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {picks.map((pick) => (
        <li key={pick.need}>
          <a
            href={`#${pick.toolId}`}
            className="group flex h-full flex-col rounded-2xl border bg-background p-6 transition-colors hover:bg-muted/50"
          >
            <span className="text-sm text-muted-foreground">{pick.need}</span>
            <span className="mt-3 flex items-center gap-2 text-xl font-medium tracking-tight">
              {nameById.get(pick.toolId)}
              <ArrowDownIcon
                aria-hidden
                className="size-4 text-muted-foreground transition-transform group-hover:translate-y-0.5"
              />
            </span>
            <span className="mt-2 leading-relaxed text-pretty text-muted-foreground">
              {pick.reason}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
