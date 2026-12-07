import type { VsComparisonCell } from "./vs-comparison-table";

// The FasterFixes cell of the custom branding row, one source for every /vs/
// table. Partial: the plan removes our branding from the widget only.
export const WHITE_LABEL_CELL: VsComparisonCell = {
  type: "partial",
  note: "White-label widget · Pro and up, or self-hosted",
};
