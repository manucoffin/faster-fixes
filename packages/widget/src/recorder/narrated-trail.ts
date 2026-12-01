// The Diagnostic Trail of a narrated Recording: the Ring Buffer's tail from
// before the start, every entry from the start to the stop within a budget,
// then a small ring until "Send". One Trail for the whole Recording: after a
// full page load it is rebuilt from the stored one and goes on. Knows nothing
// of the DOM, rrweb or the store.
import type {
  ConsoleEntry,
  DiagnosticEntry,
  DiagnosticTrail,
  NetworkEntry,
} from "@fasterfixes/core";

// The same on every Plan, measured before compression.
const NARRATED_TRAIL_DURING_MAX_BYTES = 256 * 1024;
// Per stream, as the Ring Buffer.
const NARRATED_TRAIL_AFTER_MAX_ENTRIES = 50;

type Stream = DiagnosticEntry["stream"];

type Held = {
  stream: Stream;
  entry: ConsoleEntry | NetworkEntry;
  bytes: number;
  kept: boolean;
};

export type NarratedTrail = {
  /** Takes an entry recorded now. Never stops anything. */
  add: (item: DiagnosticEntry) => void;
  /** From now on, entries go to the ring that runs until "Send". */
  stop: () => void;
  /** The Trail as of now, with how many entries each stream left out. */
  trail: () => DiagnosticTrail;
};

export type NarratedTrailOptions = {
  /**
   * The Ring Buffer as it stands at the start: never left out. On a resumed
   * Recording, the new page's Ring Buffer as it stands at the resume, which
   * joins the part captured during the Recording.
   */
  before: DiagnosticTrail;
  /** The Trail stored by the pages before this one, after a full page load. */
  held?: { trail: DiagnosticTrail; startedAt: number };
  maxDuringBytes?: number;
  maxAfterEntries?: number;
};

const encoder = new TextEncoder();

function weigh(entry: ConsoleEntry | NetworkEntry) {
  return encoder.encode(JSON.stringify(entry)).byteLength;
}

// Errors, warnings and failed requests are what a Member looks for first.
function isKept({ stream, entry }: DiagnosticEntry) {
  if (stream === "console") {
    return entry.level === "error" || entry.level === "warn";
  }
  return entry.status === 0 || entry.status >= 400;
}

// Both streams in the order the entries were recorded.
function entriesOf(trail: DiagnosticTrail): DiagnosticEntry[] {
  const entries: DiagnosticEntry[] = [
    ...trail.console.map((entry) => ({ stream: "console" as const, entry })),
    ...trail.network.map((entry) => ({ stream: "network" as const, entry })),
  ];
  // Stable: within a stream, the stored order stands.
  return entries.sort((a, b) => a.entry.timestamp - b.entry.timestamp);
}

// The same entry seen twice, whatever count it collapsed into.
function keyOf({ stream, entry }: DiagnosticEntry) {
  if (stream === "network") return `network:${JSON.stringify(entry)}`;
  const { count: _count, ...rest } = entry;
  return `console:${JSON.stringify(rest)}`;
}

function isRepeat(last: Held | undefined, entry: ConsoleEntry) {
  if (last?.stream !== "console") return false;
  const previous = last.entry as ConsoleEntry;
  return previous.level === entry.level && previous.message === entry.message;
}

export function createNarratedTrail({
  before,
  held: resumedFrom,
  maxDuringBytes = NARRATED_TRAIL_DURING_MAX_BYTES,
  maxAfterEntries = NARRATED_TRAIL_AFTER_MAX_ENTRIES,
}: NarratedTrailOptions): NarratedTrail {
  const isBeforeStart = (entry: ConsoleEntry | NetworkEntry) =>
    resumedFrom !== undefined && entry.timestamp < resumedFrom.startedAt;
  const tail: DiagnosticTrail = resumedFrom
    ? {
        console: resumedFrom.trail.console.filter(isBeforeStart),
        network: resumedFrom.trail.network.filter(isBeforeStart),
      }
    : { console: before.console.slice(), network: before.network.slice() };
  // Both streams in the order they arrived, so the oldest is first.
  const during: Held[] = [];
  let duringBytes = 0;
  const after: { console: ConsoleEntry[]; network: NetworkEntry[] } = {
    console: [],
    network: [],
  };
  const leftOut = { console: 0, network: 0, ...resumedFrom?.trail.leftOut };
  let stopped = false;
  // The last console entry, so a repeat collapses into it: consecutive within
  // its stream, whatever the network did in between.
  let lastConsole: Held | undefined;

  function leaveOutDuring() {
    while (duringBytes > maxDuringBytes && during.length > 0) {
      const lower = during.findIndex((held) => !held.kept);
      const [dropped] = during.splice(lower === -1 ? 0 : lower, 1);
      if (!dropped) return;
      duringBytes -= dropped.bytes;
      leftOut[dropped.stream] += 1;
      if (dropped === lastConsole) lastConsole = undefined;
    }
  }

  function addDuring(item: DiagnosticEntry) {
    if (item.stream === "console" && isRepeat(lastConsole, item.entry)) {
      const held = lastConsole as Held;
      const entry = held.entry as ConsoleEntry;
      const collapsed = { ...entry, count: (entry.count ?? 1) + 1 };
      const bytes = weigh(collapsed);
      duringBytes += bytes - held.bytes;
      held.entry = collapsed;
      held.bytes = bytes;
      return;
    }
    const held: Held = {
      stream: item.stream,
      entry: { ...item.entry },
      bytes: weigh(item.entry),
      kept: isKept(item),
    };
    during.push(held);
    duringBytes += held.bytes;
    if (item.stream === "console") lastConsole = held;
    leaveOutDuring();
  }

  // What the earlier pages kept counts against the budget, then the new
  // page's Ring Buffer joins it, each entry once.
  if (resumedFrom) {
    const stored = entriesOf(resumedFrom.trail).filter(
      ({ entry }) => !isBeforeStart(entry),
    );
    const seen = new Set(stored.map(keyOf));
    stored.forEach((item) => {
      const kept: Held = {
        stream: item.stream,
        entry: { ...item.entry },
        bytes: weigh(item.entry),
        kept: isKept(item),
      };
      during.push(kept);
      duringBytes += kept.bytes;
      if (item.stream === "console") lastConsole = kept;
    });
    leaveOutDuring();
    entriesOf(before)
      .filter((item) => !isBeforeStart(item.entry) && !seen.has(keyOf(item)))
      .forEach(addDuring);
  }

  function addAfter(item: DiagnosticEntry) {
    if (item.stream === "console") {
      const last = after.console.at(-1);
      if (
        last &&
        last.level === item.entry.level &&
        last.message === item.entry.message
      ) {
        last.count = (last.count ?? 1) + 1;
        return;
      }
      after.console.push({ ...item.entry });
      if (after.console.length > maxAfterEntries) {
        after.console.shift();
        leftOut.console += 1;
      }
      return;
    }
    after.network.push({ ...item.entry });
    if (after.network.length > maxAfterEntries) {
      after.network.shift();
      leftOut.network += 1;
    }
  }

  return {
    add(item) {
      if (stopped) addAfter(item);
      else addDuring(item);
    },
    stop() {
      stopped = true;
    },
    trail() {
      const duringOf = <T>(stream: Stream) =>
        during
          .filter((held) => held.stream === stream)
          .map((held) => ({ ...held.entry }) as T);
      return {
        console: [
          ...tail.console,
          ...duringOf<ConsoleEntry>("console"),
          ...after.console.map((entry) => ({ ...entry })),
        ],
        network: [
          ...tail.network,
          ...duringOf<NetworkEntry>("network"),
          ...after.network.map((entry) => ({ ...entry })),
        ],
        leftOut: { ...leftOut },
      };
    },
  };
}
