import type { VsComparisonRow } from "./vs-comparison-table";

// Rows that read the same on several /vs/ tables. A vendor whose cell differs
// keeps its own row.
export const LICENSE_ROWS: VsComparisonRow[] = [
  {
    label: "License",
    cells: ["AGPL-3.0 app · MIT widget", "Proprietary"],
  },
  {
    label: "Public source code",
    cells: [{ type: "yes" }, { type: "no" }],
  },
];

export const SELF_HOSTED_ROW: VsComparisonRow = {
  label: "Self-hostable",
  cells: [
    { type: "yes", note: "Next.js, Postgres, Inngest, R2/S3" },
    { type: "no", note: "Cloud-only" },
  ],
};

export const VIDEO_REVIEW_ROW: VsComparisonRow = {
  label: "Video review (uploaded videos)",
  cells: [
    { type: "yes", note: "Timestamped · area on the frame" },
    { type: "no" },
  ],
};

export const SESSION_REPLAY_ROW: VsComparisonRow = {
  label: "Session replay",
  cells: [
    { type: "yes", note: "Last minute before each feedback · all plans" },
    { type: "no" },
  ],
};
