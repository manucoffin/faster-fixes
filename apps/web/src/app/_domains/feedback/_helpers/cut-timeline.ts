import type {
  RecordingTimeline,
  RecordingTimelineEntry,
} from "./merge-recording-timeline";

// The one cut every surface applies when a Timeline does not fit its budget:
// entries are given up by class order, not by age.

export type CutTimelineResult<
  Entry extends RecordingTimelineEntry = RecordingTimelineEntry,
> = {
  /** In the order handed in. */
  entries: Entry[];
  leftOutCount: number;
};

/**
 * Leave out the fewest entries so `measure` of what stays is within `budget`
 * characters: the lower class first (successful requests, console messages of
 * level `log`, `info` and `debug`), oldest first, then the upper class
 * (console errors and warnings, failed requests), oldest first. Steps and
 * sentences are never left out: when they alone exceed the budget, so does
 * the result.
 */
export function cutTimeline<Entry extends RecordingTimelineEntry>(
  entries: readonly Entry[],
  budget: number,
  measure: (cut: CutTimelineResult<Entry>) => number,
): CutTimelineResult<Entry> {
  const keepAll = { entries: [...entries], leftOutCount: 0 };
  if (measure(keepAll) <= budget) return keepAll;

  const oldestFirst = (a: Entry, b: Entry) => a.timestamp - b.timestamp;
  const leaveOutOrder = [
    ...entries.filter((entry) => classOf(entry) === "lower").sort(oldestFirst),
    ...entries.filter((entry) => classOf(entry) === "upper").sort(oldestFirst),
  ];
  const leaveOut = (count: number): CutTimelineResult<Entry> => {
    const leftOut = new Set(leaveOutOrder.slice(0, count));
    return {
      entries: entries.filter((entry) => !leftOut.has(entry)),
      leftOutCount: count,
    };
  };

  // Leaving out more never makes the block longer, bar a digit of the count,
  // so the fewest that fit is found by halving.
  let fits = leaveOutOrder.length;
  let tooFew = 0;
  while (fits - tooFew > 1) {
    const middle = Math.floor((fits + tooFew) / 2);
    if (measure(leaveOut(middle)) <= budget) fits = middle;
    else tooFew = middle;
  }
  return leaveOut(fits);
}

/**
 * `cutTimeline` over a merged timeline: what the cut leaves out is added to
 * what it had already left out.
 */
export function fitTimeline<
  Entry extends RecordingTimelineEntry,
  Timeline extends Omit<RecordingTimeline, "entries"> & { entries: Entry[] },
>(
  timeline: Timeline,
  budget: number,
  measure: (timeline: Timeline) => number,
): Timeline {
  const toTimeline = ({
    entries,
    leftOutCount,
  }: CutTimelineResult<Entry>): Timeline => ({
    ...timeline,
    entries,
    droppedCount: timeline.droppedCount + leftOutCount,
  });
  return toTimeline(
    cutTimeline(timeline.entries, budget, (cut) => measure(toTimeline(cut))),
  );
}

/**
 * Whether an entry belongs to the short Timeline an Issue gives of a narrated
 * Recording: a step, a console error or warning, or a failed request. A
 * sentence, a successful request and a plain message stay behind the link.
 */
export function isShortTimelineEntry(entry: RecordingTimelineEntry): boolean {
  return entry.kind === "step" || classOf(entry) === "upper";
}

function classOf(
  entry: RecordingTimelineEntry,
): "lower" | "upper" | "always kept" {
  if (entry.kind === "console") {
    const { level } = entry.entry;
    return level === "error" || level === "warn" ? "upper" : "lower";
  }
  if (entry.kind === "network") {
    const { status } = entry.entry;
    return status === 0 || status >= 400 ? "upper" : "lower";
  }
  return "always kept";
}
