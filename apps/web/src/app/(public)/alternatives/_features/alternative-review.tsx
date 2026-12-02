import { CheckIcon, XIcon } from "lucide-react";
import Link from "next/link";
import type { AlternativeTool } from "../_types/alternative-tool";

type AlternativeReviewProps = {
  tool: AlternativeTool;
  rank: number;
  competitorName: string;
};

// One tool's review card: key facts, pros and cons, and a one-line verdict.
export function AlternativeReview({
  tool,
  rank,
  competitorName,
}: AlternativeReviewProps) {
  const facts = [
    { label: "Starting price", value: tool.startingPrice },
    {
      label: "Free plan",
      value:
        tool.freePlan.note ?? (tool.freePlan.type === "yes" ? "Yes" : "No"),
    },
    { label: "Free trial", value: tool.trial },
    { label: "Self-hosted", value: tool.selfHosted ? "Yes" : "No" },
  ];

  return (
    <article
      id={tool.id}
      className="scroll-mt-24 rounded-2xl border bg-background p-6 md:p-10"
    >
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>#{rank}</span>
        <span className="rounded-full border px-3 py-1">{tool.tag}</span>
      </div>
      <h3 className="mt-4 text-3xl font-semibold tracking-tight">
        {tool.name}
      </h3>

      <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-4 border-y py-6 md:grid-cols-4">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt className="text-sm text-muted-foreground">{fact.label}</dt>
            <dd className="mt-1 text-sm font-medium">{fact.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-6 text-lg leading-relaxed text-pretty text-muted-foreground">
        <span className="font-medium text-foreground">Best for: </span>
        {tool.bestFor}
      </p>
      <p className="mt-4 text-lg leading-relaxed text-pretty text-muted-foreground">
        {tool.summary}
      </p>

      <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
        <div>
          <h4 className="text-sm font-medium">Pros</h4>
          <ul className="mt-3 flex flex-col gap-3">
            {tool.pros.map((pro) => (
              <li key={pro} className="flex items-start gap-3">
                <CheckIcon
                  aria-hidden
                  className="mt-1 size-4 shrink-0 text-success"
                />
                <span className="leading-relaxed text-muted-foreground">
                  {pro}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="text-sm font-medium">Cons</h4>
          <ul className="mt-3 flex flex-col gap-3">
            {tool.cons.map((con) => (
              <li key={con} className="flex items-start gap-3">
                <XIcon
                  aria-hidden
                  className="mt-1 size-4 shrink-0 text-destructive"
                />
                <span className="leading-relaxed text-muted-foreground">
                  {con}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="mt-8 leading-relaxed text-pretty text-muted-foreground">
        <span className="font-medium text-foreground">
          {competitorName} still wins if{" "}
        </span>
        {tool.competitorStillWins}
      </p>

      <div className="mt-8 rounded-xl bg-muted/50 p-5">
        <p className="leading-relaxed text-pretty">
          <span className="font-medium">Verdict: </span>
          {tool.verdict}
        </p>
        {tool.vsLink && (
          <p className="mt-3 text-sm">
            <Link
              href={tool.vsLink.href}
              className="underline underline-offset-4 hover:no-underline"
            >
              {tool.vsLink.label} →
            </Link>
          </p>
        )}
      </div>
    </article>
  );
}
