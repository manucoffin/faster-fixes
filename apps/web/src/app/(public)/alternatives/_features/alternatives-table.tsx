import { cn } from "@workspace/ui/lib/utils";
import { CheckIcon, MinusIcon } from "lucide-react";
import { RankChip } from "../_components/rank-chip";
import type { AlternativeTool } from "../_types/alternative-tool";

type AvailabilityCellProps = {
  available: boolean;
  note?: string;
};

function AvailabilityCell({ available, note }: AvailabilityCellProps) {
  return (
    <div className="flex flex-col gap-1">
      {available ? (
        <CheckIcon className="size-5 text-success" aria-label="Yes" />
      ) : (
        <MinusIcon className="size-5 text-muted-foreground" aria-label="No" />
      )}
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  );
}

type AlternativesTableProps = {
  tools: AlternativeTool[];
  competitorName: string;
  footnote: string;
};

// The at-a-glance table: one row per tool, each name jumping to its review.
export function AlternativesTable({
  tools,
  competitorName,
  footnote,
}: AlternativesTableProps) {
  const columns = [
    "Best for",
    `Edge over ${competitorName}`,
    "Starting price",
    "Free plan",
    "Self-hosted",
  ];

  return (
    <div>
      <div className="overflow-hidden rounded-xl border bg-background">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse tabular-nums">
            <thead>
              <tr className="border-b bg-muted/50">
                <th
                  scope="col"
                  className="p-4 text-left text-sm font-medium md:px-6"
                >
                  Tool
                </th>
                {columns.map((column) => (
                  <th
                    key={column}
                    scope="col"
                    className="p-4 text-left text-sm font-medium md:px-6"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tools.map((tool, index) => (
                <tr
                  key={tool.id}
                  className={cn(
                    "border-b last:border-b-0",
                    tool.highlight && "bg-primary/5",
                  )}
                >
                  <th
                    scope="row"
                    className="p-4 text-left align-top text-sm font-medium md:px-6"
                  >
                    <span className="flex items-center gap-3">
                      <RankChip rank={index + 1} highlight={tool.highlight} />
                      <a
                        href={`#${tool.id}`}
                        className="underline underline-offset-4 hover:no-underline"
                      >
                        {tool.name}
                      </a>
                    </span>
                  </th>
                  <td className="p-4 align-top text-sm leading-relaxed text-muted-foreground md:px-6">
                    {tool.bestFor}
                  </td>
                  <td className="p-4 align-top text-sm leading-relaxed text-muted-foreground md:px-6">
                    {tool.edge}
                  </td>
                  <td className="p-4 align-top text-sm leading-relaxed text-muted-foreground md:px-6">
                    {tool.startingPrice}
                  </td>
                  <td className="p-4 align-top md:px-6">
                    <AvailabilityCell
                      available={tool.freePlan.type === "yes"}
                      note={tool.freePlan.note}
                    />
                  </td>
                  <td className="p-4 align-top md:px-6">
                    <AvailabilityCell available={tool.selfHosted} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p className="mt-6 max-w-3xl text-sm text-muted-foreground">{footnote}</p>
    </div>
  );
}
