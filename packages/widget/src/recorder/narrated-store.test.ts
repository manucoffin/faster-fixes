import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";

import {
  NARRATED_STORE_LIFETIME_MS,
  openNarratedStore,
  type NarratedStoreEnvironment,
} from "./narrated-store.js";

class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}

function setup() {
  let time = 1_800_000_000_000;
  const environment: NarratedStoreEnvironment = {
    indexedDB: new IDBFactory(),
    localStorage: new MemoryStorage(),
    sessionStorage: new MemoryStorage(),
    now: () => time,
    page: new EventTarget(),
  };
  return {
    environment,
    advance(ms: number) {
      time += ms;
    },
    get time() {
      return time;
    },
  };
}

function start(recordingId: string, startedAt: number) {
  return {
    recordingId,
    pageUrl: "https://customer.example/checkout",
    startedAt,
    maxDurationSeconds: 300,
  };
}

function chunk(segment: number, bytes: number[], durationMs: number) {
  return {
    segment,
    contentType: "audio/webm;codecs=opus",
    startedAt: 1_000 * segment,
    durationMs,
    bytes: new Uint8Array(bytes),
  };
}

async function openOrFail(environment: NarratedStoreEnvironment) {
  const store = await openNarratedStore(environment);
  if (!store) throw new Error("The store did not open.");
  return store;
}

async function readOrFail(store: Awaited<ReturnType<typeof openOrFail>>) {
  const reading = await store.read();
  if (!reading.ok) throw new Error("The store could not be read.");
  return reading.recording;
}

describe("openNarratedStore", () => {
  it("holds nothing before a Recording begins", async () => {
    const { environment } = setup();
    const store = await openOrFail(environment);

    expect(await readOrFail(store)).toBeNull();
    expect(await store.appendEvents([{ type: 2 }])).toBe(false);
    expect(await store.writeNote("Too late.")).toBe(false);
  });

  it("reads back what was written as soon as it is written", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);

    expect(await store.begin(start("rec-1", clock.time))).toBe(true);
    expect(await store.appendEvents([{ type: 4 }, { type: 2 }])).toBe(true);
    expect(await store.appendAudio(chunk(0, [1, 2], 1_000))).toBe(true);

    const early = await readOrFail(store);
    expect(early?.events).toEqual([{ type: 4 }, { type: 2 }]);
    expect(early?.audio.map((segment) => [...segment.bytes])).toEqual([[1, 2]]);

    expect(await store.appendEvents([{ type: 3 }])).toBe(true);
    expect(await store.appendAudio(chunk(0, [3], 2_000))).toBe(true);
    const trail = {
      console: [
        { level: "error" as const, message: "Boom", timestamp: clock.time },
      ],
      network: [],
    };
    expect(await store.writeTrail(trail)).toBe(true);
    expect(await store.writeNote("The total is wrong.")).toBe(true);

    expect(await readOrFail(store)).toEqual({
      recordingId: "rec-1",
      pageUrl: "https://customer.example/checkout",
      startedAt: clock.time,
      maxDurationSeconds: 300,
      state: "recording",
      stoppedAt: null,
      note: "The total is wrong.",
      trail,
      events: [{ type: 4 }, { type: 2 }, { type: 3 }],
      audio: [
        {
          segment: 0,
          contentType: "audio/webm;codecs=opus",
          startedAt: 0,
          durationMs: 2_000,
          bytes: new Uint8Array([1, 2, 3]),
        },
      ],
    });
  });

  it("keeps audio as bytes, one entry per segment in order", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);
    await store.begin(start("rec-1", clock.time));

    await store.appendAudio(chunk(1, [9], 500));
    await store.appendAudio(chunk(0, [1], 700));

    const recording = await readOrFail(store);
    expect(recording?.audio.map((segment) => segment.segment)).toEqual([0, 1]);
    expect(recording?.audio[0]?.bytes).toBeInstanceOf(Uint8Array);
  });

  it("moves the state from recording to stopped to send requested, never back", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);
    await store.begin(start("rec-1", clock.time));

    expect(await store.requestSend()).toBe(false);
    expect(await store.stop(clock.time + 42_000)).toBe(true);
    expect(await readOrFail(store)).toMatchObject({
      state: "stopped",
      stoppedAt: clock.time + 42_000,
    });
    expect(await store.stop(clock.time + 50_000)).toBe(false);
    expect(await store.requestSend()).toBe(true);
    expect((await readOrFail(store))?.state).toBe("sendRequested");
    expect(await store.requestSend()).toBe(false);
  });

  it("reads back at the next open whether a Recording stopped by itself", async () => {
    const clock = setup();
    const writer = await openOrFail(clock.environment);
    await writer.begin(start("rec-1", clock.time));
    expect(await writer.stop(clock.time + 9_000, true)).toBe(true);
    expect(await writer.requestSend()).toBe(true);
    writer.close();

    const store = await openOrFail(clock.environment);

    expect(await readOrFail(store)).toMatchObject({
      state: "sendRequested",
      stoppedAt: clock.time + 9_000,
      stoppedByItself: true,
    });
  });

  it("erases everything", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);
    await store.begin(start("rec-1", clock.time));
    await store.appendEvents([{ type: 2 }]);
    await store.appendAudio(chunk(0, [1], 1_000));
    await store.writeNote("A note.");

    expect(await store.erase()).toBe(true);

    expect(await readOrFail(store)).toBeNull();
    expect(await store.appendEvents([{ type: 3 }])).toBe(false);
    const reopened = await openOrFail(clock.environment);
    expect(await readOrFail(reopened)).toBeNull();
  });

  it("replaces an earlier Recording with the next one", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);
    await store.begin(start("rec-1", clock.time));
    await store.appendEvents([{ type: 2, from: "first" }]);
    await store.appendAudio(chunk(0, [1], 1_000));
    await store.writeNote("First take.");
    await store.stop(clock.time + 1_000);

    expect(await store.begin(start("rec-2", clock.time + 5_000))).toBe(true);
    await store.appendEvents([{ type: 2, from: "second" }]);

    expect(await readOrFail(store)).toMatchObject({
      recordingId: "rec-2",
      state: "recording",
      note: "",
      trail: null,
      events: [{ type: 2, from: "second" }],
      audio: [],
    });
  });

  it("keeps a Recording for 24 hours after its start, and has none past that when opened", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);
    await store.begin(start("rec-1", clock.time));
    await store.appendEvents([{ type: 2 }]);
    await store.stop(clock.time + 60_000);

    clock.advance(NARRATED_STORE_LIFETIME_MS - 1);
    const stillThere = await openOrFail(clock.environment);
    expect((await readOrFail(stillThere))?.recordingId).toBe("rec-1");

    clock.advance(1);
    const expired = await openOrFail(clock.environment);
    expect(await readOrFail(expired)).toBeNull();
  });

  it("saves the events of a write aborted by pagehide to localStorage, and stores them at the next open", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);
    await store.begin(start("rec-1", clock.time));
    await store.appendEvents([{ type: 2 }]);

    const lastWrite = store.appendEvents([{ type: 3, last: true }]);
    // The page unloads while the write is open.
    await new Promise((resolve) => setTimeout(resolve, 0));
    clock.environment.page.dispatchEvent(new Event("pagehide"));
    expect(await lastWrite).toBe(true);
    expect(await store.appendEvents([{ type: 3, after: true }])).toBe(true);
    store.close();

    const reopened = await openOrFail(clock.environment);
    expect((await readOrFail(reopened))?.events).toEqual([
      { type: 2 },
      { type: 3, last: true },
      { type: 3, after: true },
    ]);
    expect(
      clock.environment.localStorage?.getItem(
        "fasterfixes-narrated-recording-tail",
      ),
    ).toBeNull();
  });

  it("drops events left in localStorage by a Recording no longer held", async () => {
    const clock = setup();
    clock.environment.localStorage?.setItem(
      "fasterfixes-narrated-recording-tail",
      JSON.stringify({ recordingId: "gone", events: [{ type: 3 }] }),
    );

    const store = await openOrFail(clock.environment);

    expect(clock.environment.localStorage?.length).toBe(0);
    await store.begin(start("rec-1", clock.time));
    expect((await readOrFail(store))?.events).toEqual([]);
  });

  describe("the marker that tells the Widget a Recording waits", () => {
    const MARKER = "fasterfixes-narrated-recording-waiting";

    it("is set when a Recording begins and cleared when it is erased", async () => {
      const clock = setup();
      const storage = clock.environment.localStorage;
      const store = await openOrFail(clock.environment);
      expect(storage?.getItem(MARKER)).toBeNull();

      await store.begin(start("rec-1", clock.time));
      expect(storage?.getItem(MARKER)).not.toBeNull();

      await store.stop(clock.time + 1_000);
      const nextLoad = await openOrFail(clock.environment);
      expect(storage?.getItem(MARKER)).not.toBeNull();

      await nextLoad.erase();
      expect(storage?.getItem(MARKER)).toBeNull();
    });

    it("is cleared when the store is opened past the Recording's 24 hours", async () => {
      const clock = setup();
      const store = await openOrFail(clock.environment);
      await store.begin(start("rec-1", clock.time));

      clock.advance(NARRATED_STORE_LIFETIME_MS);
      await openOrFail(clock.environment);

      expect(clock.environment.localStorage?.getItem(MARKER)).toBeNull();
    });

    it("is cleared when no Recording stands behind it", async () => {
      const clock = setup();
      clock.environment.localStorage?.setItem(MARKER, "1");

      await openOrFail(clock.environment);

      expect(clock.environment.localStorage?.getItem(MARKER)).toBeNull();
    });
  });

  describe("the marker that tells a tab it was recording", () => {
    it("names the held Recording in this tab from its start, and goes with the store", async () => {
      const clock = setup();
      const store = await openOrFail(clock.environment);
      expect(store.isRecordingTab()).toBe(false);

      await store.begin(start("rec-1", clock.time));
      const nextLoad = await openOrFail(clock.environment);
      expect(nextLoad.isRecordingTab()).toBe(true);

      await nextLoad.erase();
      expect(nextLoad.isRecordingTab()).toBe(false);
      expect(clock.environment.sessionStorage?.length).toBe(0);
    });

    it("does not name a Recording this tab never made", async () => {
      const clock = setup();
      const store = await openOrFail(clock.environment);
      await store.begin(start("rec-1", clock.time));

      // Another tab: the same origin's store, its own session storage.
      const otherTab = await openOrFail({
        ...clock.environment,
        sessionStorage: new MemoryStorage(),
      });
      expect(otherTab.isRecordingTab()).toBe(false);
    });

    it("is cleared when no Recording stands behind it", async () => {
      const clock = setup();
      clock.environment.sessionStorage?.setItem(
        "fasterfixes-narrated-recording-tab",
        "gone",
      );

      await openOrFail(clock.environment);

      expect(clock.environment.sessionStorage?.length).toBe(0);
    });
  });

  it("reads back at the next page what the page before wrote, its unload tail included", async () => {
    const clock = setup();
    const first = await openOrFail(clock.environment);
    await first.begin(start("rec-1", clock.time));
    await first.appendEvents([{ type: 2, page: 1 }]);
    await first.appendAudio(chunk(0, [1, 2], 1_000));
    await first.appendAudio(chunk(0, [3], 2_000));
    await first.writeNote("The total is wrong.");
    // The page unloads: the last events go to localStorage.
    clock.environment.page.dispatchEvent(new Event("pagehide"));
    await first.appendEvents([{ type: 3, page: 1, last: true }]);
    first.close();

    const second = await openOrFail(clock.environment);
    await second.appendEvents([{ type: 2, page: 2 }]);
    await second.appendAudio(chunk(1, [4, 5], 1_000));

    const recording = await readOrFail(second);
    expect(recording?.state).toBe("recording");
    expect(recording?.note).toBe("The total is wrong.");
    expect(recording?.events).toEqual([
      { type: 2, page: 1 },
      { type: 3, page: 1, last: true },
      { type: 2, page: 2 },
    ]);
    expect(
      recording?.audio.map(({ segment, startedAt, durationMs, bytes }) => ({
        segment,
        startedAt,
        durationMs,
        bytes: [...bytes],
      })),
    ).toEqual([
      { segment: 0, startedAt: 0, durationMs: 2_000, bytes: [1, 2, 3] },
      { segment: 1, startedAt: 1_000, durationMs: 1_000, bytes: [4, 5] },
    ]);
  });

  it("goes on writing on a page restored from the back/forward cache, the hide's events kept in their place", async () => {
    const clock = setup();
    const store = await openOrFail(clock.environment);
    await store.begin(start("rec-1", clock.time));
    await store.appendEvents([{ type: 2, session: 1 }]);
    await store.appendAudio(chunk(0, [1, 2], 1_000));
    // Hidden into the cache: the last events go to localStorage, and the
    // audio the dying recorder hands over is refused without throwing.
    clock.environment.page.dispatchEvent(new Event("pagehide"));
    expect(await store.appendEvents([{ type: 3, session: 1 }])).toBe(true);
    expect(await store.appendAudio(chunk(0, [3], 2_000))).toBe(false);

    clock.environment.page.dispatchEvent(new Event("pageshow"));
    await store.appendEvents([{ type: 2, session: 2 }]);
    await store.appendAudio(chunk(1, [4], 1_000));

    const recording = await readOrFail(store);
    expect(recording?.events).toEqual([
      { type: 2, session: 1 },
      { type: 3, session: 1 },
      { type: 2, session: 2 },
    ]);
    expect(recording?.audio.map(({ segment }) => segment)).toEqual([0, 1]);
    expect(
      clock.environment.localStorage?.getItem(
        "fasterfixes-narrated-recording-tail",
      ),
    ).toBeNull();
  });

  describe("the Diagnostic Trail saved at an unload", () => {
    const TRAIL_TAIL_KEY = "fasterfixes-narrated-recording-trail";

    function trailOf(...messages: string[]) {
      return {
        console: messages.map((message, index) => ({
          level: "error" as const,
          message,
          timestamp: index,
        })),
        network: [],
        leftOut: { console: 0, network: 0 },
      };
    }

    it("joins the Recording at the next open, ahead of the Trail written before", async () => {
      const clock = setup();
      const first = await openOrFail(clock.environment);
      await first.begin(start("rec-1", clock.time));
      await first.writeTrail(trailOf("written"));
      clock.environment.page.dispatchEvent(new Event("pagehide"));
      // Handed over as the page goes away: only localStorage takes it.
      expect(
        await first.writeTrail(trailOf("written", "just before the unload")),
      ).toBe(true);
      first.close();

      const second = await openOrFail(clock.environment);
      expect((await readOrFail(second))?.trail).toEqual(
        trailOf("written", "just before the unload"),
      );
      expect(
        clock.environment.localStorage?.getItem(TRAIL_TAIL_KEY),
      ).toBeNull();
    });

    it("keeps a Trail whose write the unload aborted", async () => {
      const clock = setup();
      const first = await openOrFail(clock.environment);
      await first.begin(start("rec-1", clock.time));
      const lastWrite = first.writeTrail(trailOf("in flight"));
      await new Promise((resolve) => setTimeout(resolve, 0));
      clock.environment.page.dispatchEvent(new Event("pagehide"));
      await lastWrite;
      first.close();

      const second = await openOrFail(clock.environment);
      expect((await readOrFail(second))?.trail).toEqual(trailOf("in flight"));
    });

    it("is read back on a page restored from the back/forward cache, until a newer one is written", async () => {
      const clock = setup();
      const store = await openOrFail(clock.environment);
      await store.begin(start("rec-1", clock.time));
      clock.environment.page.dispatchEvent(new Event("pagehide"));
      await store.writeTrail(trailOf("at the hide"));
      clock.environment.page.dispatchEvent(new Event("pageshow"));

      expect((await readOrFail(store))?.trail).toEqual(trailOf("at the hide"));
      await store.writeTrail(trailOf("at the hide", "restored"));
      expect((await readOrFail(store))?.trail).toEqual(
        trailOf("at the hide", "restored"),
      );
      expect(
        clock.environment.localStorage?.getItem(TRAIL_TAIL_KEY),
      ).toBeNull();
    });

    it("goes with the Recording it belongs to", async () => {
      const clock = setup();
      const first = await openOrFail(clock.environment);
      await first.begin(start("rec-1", clock.time));
      clock.environment.page.dispatchEvent(new Event("pagehide"));
      await first.writeTrail(trailOf("rec-1"));
      first.close();

      const second = await openOrFail(clock.environment);
      await second.erase();
      expect(
        clock.environment.localStorage?.getItem(TRAIL_TAIL_KEY),
      ).toBeNull();
      await second.begin(start("rec-2", clock.time));
      expect((await readOrFail(second))?.trail).toBeNull();
    });
  });

  it("reports a store that cannot be opened without throwing", async () => {
    const clock = setup();
    const throwing = {
      ...clock.environment,
      indexedDB: {
        open() {
          throw new DOMException("Blocked.", "SecurityError");
        },
      } as unknown as IDBFactory,
    };
    const failing = {
      ...clock.environment,
      indexedDB: {
        open() {
          const request: { onerror?: () => void } = {};
          setTimeout(() => request.onerror?.(), 0);
          return request;
        },
      } as unknown as IDBFactory,
    };

    await expect(openNarratedStore(throwing)).resolves.toBeNull();
    await expect(openNarratedStore(failing)).resolves.toBeNull();
  });

  it("reports a write that fails without throwing", async () => {
    const clock = setup();
    const factory = clock.environment.indexedDB;
    let broken = false;
    const environment = {
      ...clock.environment,
      indexedDB: {
        open: (name: string, version?: number) => {
          if (broken) throw new DOMException("Gone.", "UnknownError");
          return factory.open(name, version);
        },
      } as unknown as IDBFactory,
    };
    const store = await openOrFail(environment);
    await store.begin(start("rec-1", clock.time));

    broken = true;

    expect(await store.appendEvents([{ type: 3 }])).toBe(false);
    expect(await store.appendAudio(chunk(0, [1], 1_000))).toBe(false);
    expect(await store.stop(clock.time)).toBe(false);
    expect(await store.read()).toEqual({ ok: false });
  });
});
