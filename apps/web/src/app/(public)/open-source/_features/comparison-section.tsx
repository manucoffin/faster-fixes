import { COMPETITOR_PRICES } from "@/app/(public)/_helpers/competitor-prices";
import {
  EXCHANGE_RATE_NOTE,
  formatPrice,
  formatPublishedPrice,
} from "@/app/(public)/_helpers/format-competitor-price";
import {
  ComparisonCell,
  type VsComparisonCell,
} from "../../vs/_features/vs-comparison-table";
import { SectionIntro } from "../../_components/section-intro";

const { bugherd, markerIo, usersnap } = COMPETITOR_PRICES;

const rows: { label: string; cells: VsComparisonCell[] }[] = [
  {
    label: "License",
    cells: [
      "AGPL-3.0 / MIT widget",
      "Proprietary",
      "Proprietary",
      "Proprietary",
    ],
  },
  {
    label: "Self-hostable",
    cells: [{ type: "yes" }, { type: "no" }, { type: "no" }, { type: "no" }],
  },
  {
    label: "AI coding agent (MCP)",
    cells: [
      { type: "yes", note: "Claude Code, Cursor, Windsurf" },
      { type: "yes", note: "All plans · cloud only" },
      { type: "yes", note: "All plans · cloud only" },
      { type: "yes", note: "Feedback search · cannot edit feedback" },
    ],
  },
  {
    label: "Pricing model",
    cells: [
      "Free self-hosted · flat hosted plan",
      `${formatPublishedPrice(bugherd.plans.standard, "/mo")} for ${bugherd.plans.standard.seats} members, ${formatPrice(bugherd.otherPrices.extraSeat)} per extra seat`,
      `${formatPublishedPrice(markerIo.plans.starter, "/mo")} ${markerIo.plans.starter.name} for ${markerIo.plans.starter.seats} seats`,
      `${formatPublishedPrice(usersnap.plans.starter, "/mo")} ${usersnap.plans.starter.name} for ${usersnap.plans.starter.seats} seats, then unlimited seats`,
    ],
  },
  {
    label: "Non-technical client widget",
    cells: [{ type: "yes" }, { type: "yes" }, { type: "yes" }, { type: "yes" }],
  },
  {
    label: "Auto context capture",
    cells: [
      "Screenshot, URL, DOM selector, React tree, browser, console and network logs, replay",
      "Screenshot, URL, browser · console logs and replay on Premium",
      "Screenshot, URL, browser · console and network logs, replay on Team",
      "Screenshot, video, URL, browser, console logs",
    ],
  },
];

const headers = ["FasterFixes", "BugHerd", "Marker.io", "Usersnap"] as const;

export function ComparisonSection() {
  return (
    <section className="w-full border-y bg-muted/30 py-16 md:py-24">
      <div className="container mx-auto px-4">
        <SectionIntro eyebrow="Compare" title="How FasterFixes compares">
          FasterFixes vs. the closed-source incumbents in the client-feedback
          space.
        </SectionIntro>

        <div className="mx-auto mt-12 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead>
              <tr className="border-b">
                <th className="p-4 text-left text-sm font-semibold" scope="col">
                  Feature
                </th>
                {headers.map((h, i) => (
                  <th
                    key={h}
                    scope="col"
                    className={`p-4 text-left text-sm font-semibold ${
                      i === 0 ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className="border-b last:border-b-0">
                  <th
                    scope="row"
                    className="p-4 text-left align-top text-sm font-medium"
                  >
                    {row.label}
                  </th>
                  {row.cells.map((cell, i) => (
                    <td key={i} className="p-4 align-top">
                      <ComparisonCell cell={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-muted-foreground">
          Pricing as publicly listed at time of writing. Check each vendor for
          current plans. {EXCHANGE_RATE_NOTE}
        </p>
      </div>
    </section>
  );
}
