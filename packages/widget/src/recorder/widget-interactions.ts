// Keeps the Reviewer's interactions with the Widget out of a Recording. The
// Widget's host is blocked and its shadow root never serialized, but rrweb
// still reports a pointer, focus, input or scroll inside it, naming the host or
// a node it never recorded (-1). Plain data in and out, so it is tested
// without a browser.

// rrweb's EventType and IncrementalSource values; `@rrweb/types` is a
// types-only dependency here.
const INCREMENTAL_SNAPSHOT = 3;
const SELECTION = 14;

type Position = { id: number };
type Range = { start: number; end: number };
type IncrementalData = {
  source?: number;
  id?: unknown;
  positions?: Position[];
  ranges?: Range[];
};

/**
 * The event without what targets a node outside the page, or `null` when
 * nothing is left. `isPageNode` says whether a recorded node id is part of the
 * page rather than the Widget; it is never asked about -1.
 */
export function withoutWidgetTargets<E extends { type: number }>(
  event: E,
  isPageNode: (id: number) => boolean,
): E | null {
  if (event.type !== INCREMENTAL_SNAPSHOT) return event;
  const data = (event as { data?: IncrementalData }).data;
  if (!data) return event;
  const onPage = (id: number) => id !== -1 && isPageNode(id);

  if (typeof data.id === "number" && !onPage(data.id)) return null;

  // Pointer, touch and drag moves carry a batch of positions.
  if (Array.isArray(data.positions)) {
    const positions = data.positions.filter(({ id }) => onPage(id));
    if (positions.length === 0) return null;
    if (positions.length === data.positions.length) return event;
    return { ...event, data: { ...data, positions } };
  }

  if (data.source === SELECTION && Array.isArray(data.ranges)) {
    const ranges = data.ranges.filter(
      ({ start, end }) => onPage(start) && onPage(end),
    );
    if (ranges.length === 0) return null;
    if (ranges.length === data.ranges.length) return event;
    return { ...event, data: { ...data, ranges } };
  }

  return event;
}
