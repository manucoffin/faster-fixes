import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { ArrowDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { VsHero } from "../../vs/_features/vs-hero";
import { RankChip } from "../_components/rank-chip";
import type { AlternativeTool } from "../_types/alternative-tool";

export const ALTERNATIVES_ANCHORS = {
  compare: "compare",
  pick: "pick-by-need",
  reviews: "reviews",
  faq: "faq",
} as const;

type AlternativesShortlistProps = {
  tools: AlternativeTool[];
  pricingCheckedOn: string;
};

// The ranked list in the hero: every tool one click from its review.
function AlternativesShortlist({
  tools,
  pricingCheckedOn,
}: AlternativesShortlistProps) {
  return (
    <nav
      aria-label="Alternatives on this page"
      className="w-full overflow-hidden rounded-xl border bg-background"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b px-5 py-4">
        <p className="text-sm font-medium">
          {tools.length} alternatives, ranked
        </p>
        <p className="text-xs text-muted-foreground">
          Pricing checked {pricingCheckedOn}
        </p>
      </div>
      <ol className="divide-y">
        {tools.map((tool, index) => (
          <li key={tool.id}>
            <a
              href={`#${tool.id}`}
              className={cn(
                "group flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/60",
                tool.highlight && "bg-primary/5 hover:bg-primary/10",
              )}
            >
              <RankChip rank={index + 1} highlight={tool.highlight} />
              <span className="font-medium">{tool.name}</span>
              <span className="ml-auto hidden truncate text-sm text-muted-foreground sm:block">
                {tool.tag}
              </span>
              <ArrowDownIcon
                aria-hidden
                className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-y-0.5 sm:ml-0"
              />
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

type AlternativesHeroProps = {
  breadcrumbLabel: string;
  title: ReactNode;
  description: ReactNode;
  tools: AlternativeTool[];
  pricingCheckedOn: string;
};

export function AlternativesHero({
  breadcrumbLabel,
  title,
  description,
  tools,
  pricingCheckedOn,
}: AlternativesHeroProps) {
  return (
    <VsHero
      breadcrumbLabel={breadcrumbLabel}
      title={title}
      description={description}
      actions={
        <div className="flex flex-col gap-4 sm:flex-row">
          <Button asChild size="lg">
            <a href={`#${ALTERNATIVES_ANCHORS.compare}`}>
              Compare the {tools.length} tools
              <ArrowDownIcon />
            </a>
          </Button>
          <Button asChild variant="outline" size="lg">
            <a href={`#${ALTERNATIVES_ANCHORS.pick}`}>Pick by need</a>
          </Button>
        </div>
      }
      illustration={
        <AlternativesShortlist
          tools={tools}
          pricingCheckedOn={pricingCheckedOn}
        />
      }
    />
  );
}
