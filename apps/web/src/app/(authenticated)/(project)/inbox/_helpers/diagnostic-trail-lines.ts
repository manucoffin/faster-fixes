import type { DiagnosticTrail } from "@fasterfixes/core";

// Lines the log and the diagnostics view add to the Diagnostic Trail's own
// entries: what was left out at capture, and how often an entry repeated.

export type DiagnosticTrailLeftOut = NonNullable<DiagnosticTrail["leftOut"]>;

/**
 * The left-out counts the Trail carries, per stream, `null` when it carries
 * none. Read defensively: the Trail is stored as JSON.
 */
export function readDiagnosticTrailLeftOut(
  trail: unknown,
): DiagnosticTrailLeftOut | null {
  if (typeof trail !== "object" || trail === null) return null;
  const { leftOut } = trail as { leftOut?: unknown };
  if (typeof leftOut !== "object" || leftOut === null) return null;
  const { console, network } = leftOut as Record<string, unknown>;
  return { console: readCount(console), network: readCount(network) };
}

function readCount(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : 0;
}

/**
 * How many entries the Trail left out, such as "42 entries left out: 30
 * console, 12 network.", or `null` when none was.
 */
export function diagnosticTrailLeftOutLine(
  leftOut: DiagnosticTrailLeftOut | null | undefined,
): string | null {
  const consoleCount = leftOut?.console ?? 0;
  const networkCount = leftOut?.network ?? 0;
  if (consoleCount > 0 && networkCount > 0) {
    const total = consoleCount + networkCount;
    return `${total} entries left out: ${consoleCount} console, ${networkCount} network.`;
  }
  if (consoleCount > 0) return `${entriesLeftOut(consoleCount, "console")}.`;
  if (networkCount > 0) return `${entriesLeftOut(networkCount, "network")}.`;
  return null;
}

function entriesLeftOut(count: number, stream: string): string {
  return `${count} ${stream} ${count === 1 ? "entry" : "entries"} left out`;
}

/**
 * The badge of a console entry that stands for several identical messages,
 * such as "×12", or `null` for an entry that did not repeat.
 */
export function consoleRepeatLabel(count: number | undefined): string | null {
  return count !== undefined && count > 1 ? `×${count}` : null;
}

/**
 * The stream to open the Trail on: the one that holds the errors, console
 * first, then the one that holds anything.
 */
export function pickDiagnosticStream({
  console,
  network,
}: Pick<DiagnosticTrail, "console" | "network">): "console" | "network" {
  if (console.some((entry) => entry.level === "error")) return "console";
  // A status of 0 is a request that never got a response.
  const hasFailedRequest = network.some(
    (entry) => entry.status === 0 || entry.status >= 400,
  );
  if (hasFailedRequest) return "network";
  return console.length === 0 && network.length > 0 ? "network" : "console";
}
