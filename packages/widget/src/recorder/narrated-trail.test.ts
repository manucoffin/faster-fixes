import type {
  ConsoleEntry,
  ConsoleLevel,
  DiagnosticEntry,
  NetworkEntry,
} from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import { createNarratedTrail } from "./narrated-trail.js";

let clock = 0;

function log(message: string, level: ConsoleLevel = "log"): DiagnosticEntry {
  clock += 1;
  return { stream: "console", entry: { level, message, timestamp: clock } };
}

function request(url: string, status = 200): DiagnosticEntry {
  clock += 1;
  return {
    stream: "network",
    entry: { method: "GET", url, status, duration: 5, timestamp: clock },
  };
}

function consoleOf(entry: DiagnosticEntry) {
  return entry.entry as ConsoleEntry;
}

function networkOf(entry: DiagnosticEntry) {
  return entry.entry as NetworkEntry;
}

const EMPTY = { console: [], network: [] };

function weight(entry: DiagnosticEntry) {
  return new TextEncoder().encode(JSON.stringify(entry.entry)).byteLength;
}

describe("createNarratedTrail", () => {
  it("keeps the tail from before the start whole, before what came during", () => {
    const before = {
      console: [consoleOf(log("before 1")), consoleOf(log("before 2"))],
      network: [networkOf(request("/before"))],
    };
    const trail = createNarratedTrail({ before, maxDuringBytes: 1 });

    trail.add(log("during"));
    trail.add(request("/during"));

    // A budget too small for anything during leaves the tail untouched.
    expect(trail.trail()).toEqual({
      ...before,
      leftOut: { console: 1, network: 1 },
    });
  });

  it("keeps every entry during within the budget, in the order it came", () => {
    const trail = createNarratedTrail({ before: EMPTY });
    const entries = Array.from({ length: 300 }, (_, index) =>
      index % 2 === 0 ? log(`message ${String(index)}`) : request(`/${index}`),
    );
    entries.forEach((entry) => trail.add(entry));

    const { console: logs, network, leftOut } = trail.trail();
    expect(logs).toHaveLength(150);
    expect(network).toHaveLength(150);
    expect(logs[0]?.message).toBe("message 0");
    expect(leftOut).toEqual({ console: 0, network: 0 });
  });

  it("stays within 256 KB during by default", () => {
    const trail = createNarratedTrail({ before: EMPTY });
    const long = "x".repeat(2_000);
    for (let index = 0; index < 400; index += 1) {
      trail.add(log(`${String(index)} ${long}`));
    }

    const { console: logs, leftOut } = trail.trail();
    const bytes = logs.reduce(
      (sum, entry) => sum + weight({ stream: "console", entry }),
      0,
    );
    expect(bytes).toBeLessThanOrEqual(256 * 1024);
    expect(logs.length + (leftOut?.console ?? 0)).toBe(400);
    // The oldest go first.
    expect(logs.at(-1)?.message.startsWith("399 ")).toBe(true);
  });

  it("collapses consecutive identical console entries into one with a count", () => {
    const trail = createNarratedTrail({ before: EMPTY });
    trail.add(log("loop"));
    trail.add(request("/between"));
    trail.add(log("loop"));
    trail.add(log("loop"));
    trail.add(log("loop", "warn"));
    trail.add(log("loop"));

    expect(
      trail.trail().console.map(({ message, level, count }) => ({
        message,
        level,
        count,
      })),
    ).toEqual([
      { message: "loop", level: "log", count: 3 },
      { message: "loop", level: "warn", count: undefined },
      { message: "loop", level: "log", count: undefined },
    ]);
  });

  it("leaves out the lower class oldest first, and errors, warnings and failed requests last", () => {
    const kept = [
      log("an error", "error"),
      log("a warning", "warn"),
      request("/failed", 500),
      request("/offline", 0),
    ];
    const lower = [
      log("a log"),
      log("an info", "info"),
      log("a debug", "debug"),
      request("/ok", 200),
      request("/redirect", 304),
    ];
    const budget =
      kept.reduce((sum, entry) => sum + weight(entry), 0) +
      weight(lower[4] as DiagnosticEntry);
    const trail = createNarratedTrail({
      before: EMPTY,
      maxDuringBytes: budget,
    });
    [lower[0], kept[0], lower[1], kept[1], lower[2], kept[2], lower[3]]
      .concat([kept[3], lower[4]])
      .forEach((entry) => trail.add(entry as DiagnosticEntry));

    const result = trail.trail();
    expect(result.console.map(({ message }) => message)).toEqual([
      "an error",
      "a warning",
    ]);
    expect(result.network.map(({ url }) => url)).toEqual([
      "/failed",
      "/offline",
      "/redirect",
    ]);
    expect(result.leftOut).toEqual({ console: 3, network: 1 });

    // A newer entry of the lower class still goes before an older error.
    trail.add(log("one more error", "error"));
    expect(trail.trail().network.map(({ url }) => url)).toEqual([
      "/failed",
      "/offline",
    ]);
  });

  it("leaves out the oldest error once no entry of the lower class is left", () => {
    const first = log("error 1", "error");
    const trail = createNarratedTrail({
      before: EMPTY,
      maxDuringBytes: weight(first) * 2,
    });
    trail.add(first);
    trail.add(log("error 2", "error"));
    trail.add(log("error 3", "error"));

    const result = trail.trail();
    expect(result.console.map(({ message }) => message)).toEqual([
      "error 2",
      "error 3",
    ]);
    expect(result.leftOut).toEqual({ console: 1, network: 0 });
  });

  it("keeps a ring of 50 entries per stream after the stop, counting what fell off", () => {
    const trail = createNarratedTrail({ before: EMPTY });
    trail.add(log("during"));
    trail.stop();
    for (let index = 0; index < 60; index += 1) {
      trail.add(log(`after ${String(index)}`));
      trail.add(request(`/after/${String(index)}`));
    }
    trail.add(log("after 59"));

    const { console: logs, network, leftOut } = trail.trail();
    expect(logs).toHaveLength(51);
    expect(logs[0]?.message).toBe("during");
    expect(logs[1]?.message).toBe("after 10");
    expect(logs.at(-1)).toMatchObject({ message: "after 59", count: 2 });
    expect(network).toHaveLength(50);
    expect(network[0]?.url).toBe("/after/10");
    expect(leftOut).toEqual({ console: 10, network: 10 });
  });

  it("carries a zero count per stream when nothing was left out", () => {
    const trail = createNarratedTrail({ before: EMPTY });
    expect(trail.trail()).toEqual({
      console: [],
      network: [],
      leftOut: { console: 0, network: 0 },
    });
  });
});

describe("createNarratedTrail after a full page load", () => {
  // The first page's Trail, as the store holds it: the tail from before the
  // start, then what came during.
  function firstPage() {
    const tailLog = consoleOf(log("first page, before the start"));
    const tailRequest = networkOf(request("/first/before"));
    const startedAt = clock + 1;
    const during = {
      console: [consoleOf(log("first page, during", "error"))],
      network: [networkOf(request("/first/during"))],
    };
    const trail = createNarratedTrail({
      before: { console: [tailLog], network: [tailRequest] },
    });
    trail.add({ stream: "console", entry: during.console[0] as ConsoleEntry });
    trail.add({ stream: "network", entry: during.network[0] as NetworkEntry });
    return { startedAt, trail: trail.trail(), tailLog, tailRequest };
  }

  it("goes on from the stored Trail, and the new page's Ring Buffer joins it", () => {
    const stored = firstPage();
    const secondPageBuffer = {
      console: [consoleOf(log("second page, before the resume"))],
      network: [networkOf(request("/second/before"))],
    };
    const trail = createNarratedTrail({
      before: secondPageBuffer,
      held: { trail: stored.trail, startedAt: stored.startedAt },
    });
    trail.add(log("second page, during"));

    const result = trail.trail();
    expect(result.console.map(({ message }) => message)).toEqual([
      "first page, before the start",
      "first page, during",
      "second page, before the resume",
      "second page, during",
    ]);
    expect(result.network.map(({ url }) => url)).toEqual([
      "/first/before",
      "/first/during",
      "/second/before",
    ]);
    expect(result.leftOut).toEqual({ console: 0, network: 0 });
  });

  it("joins an entry the stored Trail already holds once", () => {
    const stored = firstPage();
    const trail = createNarratedTrail({
      // The same entries again, one of them collapsed further since.
      before: {
        console: [
          stored.tailLog,
          { ...(stored.trail.console[1] as ConsoleEntry), count: 2 },
        ],
        network: stored.trail.network,
      },
      held: { trail: stored.trail, startedAt: stored.startedAt },
    });

    expect(trail.trail()).toEqual(stored.trail);
  });

  it("never leaves out the tail from before the start, and carries the counts left out", () => {
    const stored = firstPage();
    const trail = createNarratedTrail({
      before: EMPTY,
      held: {
        trail: { ...stored.trail, leftOut: { console: 4, network: 7 } },
        startedAt: stored.startedAt,
      },
      maxDuringBytes: 1,
    });
    trail.add(request("/second/during"));

    const result = trail.trail();
    expect(result.console).toEqual([stored.tailLog]);
    expect(result.network).toEqual([stored.tailRequest]);
    // The first page's two entries during and the second page's one.
    expect(result.leftOut).toEqual({ console: 5, network: 9 });
  });

  it("counts what the earlier pages kept against the budget, the lower class going first across the join", () => {
    const stored = firstPage();
    const kept = stored.trail.console[1] as ConsoleEntry;
    const failed = request("/second/failed", 500);
    const ok = request("/second/ok");
    const trail = createNarratedTrail({
      before: EMPTY,
      held: { trail: stored.trail, startedAt: stored.startedAt },
      maxDuringBytes:
        weight({ stream: "console", entry: kept }) + weight(failed),
    });
    trail.add(failed);
    trail.add(ok);

    const result = trail.trail();
    // The first page's error and the second page's failed request stay; the
    // first page's successful request goes before them, then the newer one.
    expect(result.console.map(({ message }) => message)).toEqual([
      "first page, before the start",
      "first page, during",
    ]);
    expect(result.network.map(({ url }) => url)).toEqual([
      "/first/before",
      "/second/failed",
    ]);
    expect(result.leftOut).toEqual({ console: 0, network: 2 });
  });

  it("collapses a repeat across the join into the stored entry", () => {
    const stored = firstPage();
    const trail = createNarratedTrail({
      before: EMPTY,
      held: { trail: stored.trail, startedAt: stored.startedAt },
    });
    trail.add(log("first page, during", "error"));

    expect(trail.trail().console.at(-1)).toMatchObject({
      message: "first page, during",
      count: 2,
    });
  });
});
