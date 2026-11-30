import { describe, expect, it } from "vitest";

import { withoutWidgetTargets } from "./widget-interactions.js";

// The Widget's host, as the page's recording names it.
const HOST = 40;
const isPageNode = (id: number) => id !== HOST;

function incremental(data: Record<string, unknown>) {
  return { type: 3, timestamp: 1_000, data };
}

describe("withoutWidgetTargets", () => {
  it("keeps a click on the page", () => {
    const click = incremental({ source: 2, type: 2, id: 7, x: 10, y: 20 });
    expect(withoutWidgetTargets(click, isPageNode)).toBe(click);
  });

  it.each([
    ["a click inside the Widget's shadow root", { source: 2, type: 2, id: -1 }],
    ["a click on the Widget's host", { source: 2, type: 2, id: HOST }],
    ["a focus inside the Widget", { source: 2, type: 5, id: -1 }],
    ["an input in the Widget's note", { source: 5, id: -1, text: "**" }],
    ["a scroll of the Widget's list", { source: 3, id: -1, x: 0, y: 40 }],
    ["a style sheet adopted by the Widget", { source: 15, id: -1 }],
  ])("drops %s", (_, data) => {
    expect(withoutWidgetTargets(incremental(data), isPageNode)).toBeNull();
  });

  it("keeps only the pointer positions over the page", () => {
    const move = incremental({
      source: 1,
      positions: [
        { x: 1, y: 1, id: 7, timeOffset: -20 },
        { x: 2, y: 2, id: -1, timeOffset: -10 },
        { x: 3, y: 3, id: HOST, timeOffset: 0 },
      ],
    });
    expect(withoutWidgetTargets(move, isPageNode)).toEqual(
      incremental({
        source: 1,
        positions: [{ x: 1, y: 1, id: 7, timeOffset: -20 }],
      }),
    );
  });

  it("drops a pointer move entirely over the Widget", () => {
    const move = incremental({
      source: 1,
      positions: [{ x: 2, y: 2, id: -1, timeOffset: 0 }],
    });
    expect(withoutWidgetTargets(move, isPageNode)).toBeNull();
  });

  it("keeps only the text selections within the page", () => {
    const selection = incremental({
      source: 14,
      ranges: [
        { start: 7, startOffset: 0, end: 8, endOffset: 3 },
        { start: HOST, startOffset: 0, end: HOST, endOffset: 1 },
      ],
    });
    expect(withoutWidgetTargets(selection, isPageNode)).toEqual(
      incremental({
        source: 14,
        ranges: [{ start: 7, startOffset: 0, end: 8, endOffset: 3 }],
      }),
    );
  });

  it("leaves mutations, snapshots and custom events alone", () => {
    const mutation = incremental({
      source: 0,
      adds: [],
      removes: [],
      texts: [],
      attributes: [],
    });
    const snapshot = { type: 2, timestamp: 1_000, data: { node: {} } };
    const custom = { type: 5, timestamp: 1_000, data: { tag: "t" } };
    for (const event of [mutation, snapshot, custom]) {
      expect(withoutWidgetTargets(event, isPageNode)).toBe(event);
    }
  });

  it("never asks about a node rrweb did not record", () => {
    const asked: number[] = [];
    withoutWidgetTargets(incremental({ source: 2, id: -1 }), (id) => {
      asked.push(id);
      return true;
    });
    expect(asked).toEqual([]);
  });
});
