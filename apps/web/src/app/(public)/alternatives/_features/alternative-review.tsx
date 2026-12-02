import { cn } from "@workspace/ui/lib/utils";
import { ArrowRightIcon, CheckIcon, MinusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { SectionBody } from "../../features/_components/section-body";
import { RankChip } from "../_components/rank-chip";
import type { AlternativeTool } from "../_types/alternative-tool";

type ReviewFact = {
  label: string;
  value: string;
  // Yes/no facts carry a mark, so the rail reads at a glance.
  available?: boolean;
};

type ReviewFactsProps = {
  facts: ReviewFact[];
};

function ReviewFacts({ facts }: ReviewFactsProps) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-1 lg:gap-0 lg:divide-y lg:border-y">
      {facts.map((fact) => (
        <div key={fact.label} className="lg:py-4">
          <dt className="text-sm text-muted-foreground">{fact.label}</dt>
          <dd className="mt-1 flex items-start gap-2 text-sm font-medium tabular-nums">
            {fact.available !== undefined &&
              (fact.available ? (
                <CheckIcon
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-success"
                />
              ) : (
                <MinusIcon
                  aria-hidden
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
              ))}
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type ProsConsPanelProps = {
  title: string;
  items: string[];
  tone: "pro" | "con";
};

function ProsConsPanel({ title, items, tone }: ProsConsPanelProps) {
  const isPro = tone === "pro";
  const Icon = isPro ? CheckIcon : XIcon;

  return (
    <div
      className={cn(
        "rounded-lg border p-5 md:p-6",
        isPro
          ? "border-success/25 bg-success/5"
          : "border-destructive/25 bg-destructive/5",
      )}
    >
      <h4 className="flex items-center gap-2.5 text-sm font-semibold">
        <span
          className={cn(
            "flex size-5 items-center justify-center rounded-full",
            isPro
              ? "bg-success text-success-foreground"
              : "bg-destructive text-destructive-foreground",
          )}
        >
          <Icon aria-hidden className="size-3" strokeWidth={3} />
        </span>
        {title}
      </h4>
      <ul className="mt-4 flex flex-col gap-3">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-3">
            <Icon
              aria-hidden
              className={cn(
                "mt-1 size-4 shrink-0",
                isPro ? "text-success" : "text-destructive",
              )}
            />
            <span className="leading-relaxed text-pretty text-foreground/80">
              {item}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

type AlternativeReviewProps = {
  tool: AlternativeTool;
  rank: number;
  competitorName: string;
};

// One tool's review: a rail of key facts beside the verdict, the review, and pros and cons.
export function AlternativeReview({
  tool,
  rank,
  competitorName,
}: AlternativeReviewProps) {
  const facts: ReviewFact[] = [
    { label: "Starting price", value: tool.startingPrice },
    {
      label: "Free plan",
      value:
        tool.freePlan.note ?? (tool.freePlan.type === "yes" ? "Yes" : "No"),
      available: tool.freePlan.type === "yes",
    },
    { label: "Free trial", value: tool.trial },
    {
      label: "Self-hosted",
      value: tool.selfHosted ? "Yes" : "No",
      available: tool.selfHosted,
    },
  ];

  return (
    <article
      id={tool.id}
      className={cn(
        "scroll-mt-24 overflow-hidden rounded-xl border bg-background",
        tool.highlight && "border-primary/40",
      )}
    >
      <div className="grid grid-cols-1 lg:grid-cols-[18rem_1fr]">
        <div
          className={cn(
            "flex flex-col gap-6 border-b p-6 md:p-8 lg:border-r lg:border-b-0",
            tool.highlight ? "bg-primary/5" : "bg-muted/40",
          )}
        >
          <div>
            <RankChip rank={rank} highlight={tool.highlight} />
            <h3 className="mt-4 text-3xl font-semibold tracking-tight">
              {tool.name}
            </h3>
            <p
              className={cn(
                "mt-1.5 text-sm font-medium",
                tool.highlight ? "text-primary" : "text-muted-foreground",
              )}
            >
              {tool.tag}
            </p>
          </div>

          <ReviewFacts facts={facts} />

          {tool.vsLink && (
            <Link
              href={tool.vsLink.href}
              className="group inline-flex items-center gap-2 text-sm font-medium underline-offset-4 hover:underline lg:mt-auto"
            >
              {tool.vsLink.label}
              <ArrowRightIcon
                aria-hidden
                className="size-4 transition-transform group-hover:translate-x-0.5"
              />
            </Link>
          )}
        </div>

        <div className="p-6 md:p-8 lg:p-10">
          <p className="max-w-[40ch] text-xl leading-snug font-medium tracking-tight text-balance md:text-2xl">
            {tool.verdict}
          </p>

          <SectionBody className="mt-5 max-w-[68ch] gap-4">
            <p>
              <span className="font-medium text-foreground">Best for: </span>
              {tool.bestFor}
            </p>
            <p>{tool.summary}</p>
          </SectionBody>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            <ProsConsPanel title="Pros" items={tool.pros} tone="pro" />
            <ProsConsPanel title="Cons" items={tool.cons} tone="con" />
          </div>

          <p className="mt-8 max-w-[68ch] leading-relaxed text-pretty text-muted-foreground">
            <span className="font-medium text-foreground">
              {competitorName} still wins if{" "}
            </span>
            {tool.competitorStillWins}
          </p>
        </div>
      </div>
    </article>
  );
}
