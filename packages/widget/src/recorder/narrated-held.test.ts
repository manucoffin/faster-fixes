import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";

import { readHeldNarrated } from "./narrated-held.js";
import { openNarratedStore } from "./narrated-store.js";
import type { NarratedStore } from "./narrated-store.js";

const STARTED_AT = 1_800_000_000_000;

// The tab's own storage, as it survives a page load.
function tabStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => items.delete(key),
    setItem: (key, value) => items.set(key, value),
  };
}

// The browser's Web Locks for one origin, shared by its pages, each with a
// `LockManager` of its own. A page that goes away frees what it held, as the
// browser does for one that crashed: no clean unload is needed.
function originLocks() {
  let holder: { page: object; free: () => void } | null = null;
  const waiting: { take: () => void }[] = [];

  function forPage() {
    const page = {};
    const locks = {
      request(
        name: string,
        options: LockOptions,
        callback: (lock: Lock | null) => unknown,
      ) {
        return new Promise((resolve, reject) => {
          const take = () => {
            let freed = false;
            const free = () => {
              if (freed) return;
              freed = true;
              if (holder?.page === page) holder = null;
              waiting.shift()?.take();
            };
            holder = { page, free };
            const lock = { name, mode: "exclusive" } as Lock;
            void Promise.resolve(callback(lock)).then((value) => {
              free();
              resolve(value);
            });
          };
          if (!holder) {
            take();
          } else if (options.ifAvailable) {
            void Promise.resolve(callback(null)).then(resolve);
          } else {
            const entry = { take };
            waiting.push(entry);
            options.signal?.addEventListener("abort", () => {
              const index = waiting.indexOf(entry);
              if (index === -1) return;
              waiting.splice(index, 1);
              reject(new DOMException("Aborted.", "AbortError"));
            });
          }
        });
      },
    } as unknown as LockManager;
    return {
      locks,
      gone() {
        if (holder?.page === page) holder.free();
      },
    };
  }

  return { forPage, isHeld: () => holder !== null };
}

function environment(
  indexedDB: IDBFactory,
  sessionStorage: Storage | null,
  locks: LockManager | null,
) {
  return {
    indexedDB,
    localStorage: null,
    sessionStorage,
    now: () => STARTED_AT + 60_000,
    page: new EventTarget(),
    locks,
  };
}

async function open(
  indexedDB: IDBFactory,
  sessionStorage: Storage | null = null,
  locks: LockManager | null = null,
) {
  const store = await openNarratedStore(
    environment(indexedDB, sessionStorage, locks),
  );
  if (!store) throw new Error("The store did not open.");
  return store;
}

// What an earlier page left: the next load opens the store afresh.
async function leftByAnEarlierPage(
  write: (store: NarratedStore) => Promise<unknown>,
  // The tab's storage when the next load is in the tab that was recording.
  sessionStorage: Storage | null = null,
) {
  const indexedDB = new IDBFactory();
  const writer = await open(indexedDB, sessionStorage);
  await writer.begin({
    recordingId: "recording-1",
    pageUrl: "https://customer.example/checkout",
    startedAt: STARTED_AT,
    maxDurationSeconds: 300,
  });
  await writer.appendEvents([{ type: 2, timestamp: STARTED_AT + 1 }]);
  await write(writer);
  writer.close();
  return open(indexedDB, sessionStorage);
}

const now = () => STARTED_AT + 60_000;

describe("readHeldNarrated", () => {
  it("offers a Recording stopped and left unsent, with its note, as a take", async () => {
    const store = await leftByAnEarlierPage(async (writer) => {
      await writer.writeNote("The total is wrong.");
      await writer.stop(STARTED_AT + 12_000);
    });

    const held = await readHeldNarrated(store, now, false);

    if (held.outcome !== "unsent") throw new Error("Nothing was offered.");
    expect(held.note).toBe("The total is wrong.");
    expect(held.stoppedByItself).toBe(false);
    expect(held.take).toMatchObject({
      recordingId: "recording-1",
      pageUrl: "https://customer.example/checkout",
      startedAt: STARTED_AT,
      durationMs: 12_000,
      audio: [{ startedAt: STARTED_AT, durationMs: 12_000 }],
    });
  });

  it("hands over a take that erases the Recording", async () => {
    const store = await leftByAnEarlierPage((writer) =>
      writer.stop(STARTED_AT + 12_000),
    );
    const held = await readHeldNarrated(store, now, false);
    if (held.outcome !== "unsent") throw new Error("Nothing was offered.");

    await held.take.kept.erase();

    const reading = await store.read();
    expect(reading).toEqual({ ok: true, recording: null });
  });

  it("hands a take whose send was requested back to be sent again, with its identifier and note", async () => {
    const store = await leftByAnEarlierPage(async (writer) => {
      await writer.writeNote("Sent before the reload.");
      await writer.stop(STARTED_AT + 12_000);
      await writer.requestSend();
    });

    const held = await readHeldNarrated(store, now, false);

    if (held.outcome !== "resumeUpload") throw new Error("Not sent again.");
    expect(held.note).toBe("Sent before the reload.");
    expect(held.take).toMatchObject({
      recordingId: "recording-1",
      pageUrl: "https://customer.example/checkout",
      durationMs: 12_000,
    });
  });

  it("offers nothing when the origin holds nothing", async () => {
    const store = await open(new IDBFactory());

    expect(await readHeldNarrated(store, now, false)).toEqual({
      outcome: "nothing",
    });
  });

  it("leaves a Recording in progress in another tab alone where the browser cannot tell whether that tab is live", async () => {
    const store = await leftByAnEarlierPage(() => Promise.resolve());

    expect(await readHeldNarrated(store, now, false)).toEqual({
      outcome: "nothing",
    });
  });

  it("offers nothing when the store cannot be read, and throws nothing", async () => {
    const store = await open(new IDBFactory());
    const unreadable: NarratedStore = {
      ...store,
      read: () => Promise.resolve({ ok: false }),
    };

    expect(await readHeldNarrated(unreadable, now, false)).toEqual({
      outcome: "nothing",
    });
  });

  describe("a Recording this tab was making that cannot go on", () => {
    // The last instant captured: an event 20 s in, a segment ending at 18 s.
    async function heldInThisTab() {
      return leftByAnEarlierPage(async (writer) => {
        await writer.appendEvents([
          { type: 3, timestamp: STARTED_AT + 20_000 },
        ]);
        await writer.appendAudio({
          segment: 0,
          contentType: "audio/webm",
          startedAt: STARTED_AT,
          durationMs: 18_000,
          bytes: new Uint8Array([1, 2, 3]),
        });
      }, tabStorage());
    }

    it("stops at the last instant captured once the maximum has passed", async () => {
      const store = await heldInThisTab();
      const afterMaximum = () => STARTED_AT + 400_000;

      const held = await readHeldNarrated(store, afterMaximum, false);

      if (held.outcome !== "unsent") throw new Error("Nothing was offered.");
      expect(held.stoppedByItself).toBe(true);
      expect(held.take.durationMs).toBe(20_000);
      const reading = await store.read();
      expect(reading.ok && reading.recording).toMatchObject({
        state: "stopped",
        stoppedAt: STARTED_AT + 20_000,
        stoppedByItself: true,
      });
    });

    it("stops there on a page that blocks the microphone", async () => {
      const store = await heldInThisTab();

      const held = await readHeldNarrated(store, now, true);

      if (held.outcome !== "unsent") throw new Error("Nothing was offered.");
      expect(held.stoppedByItself).toBe(true);
      expect(held.take.durationMs).toBe(20_000);
      expect(held.take.audio).toMatchObject([{ durationMs: 18_000 }]);
    });

    it("is offered as stopped by itself again at a later load", async () => {
      const indexedDB = new IDBFactory();
      const sessionStorage = tabStorage();
      const writer = await open(indexedDB, sessionStorage);
      await writer.begin({
        recordingId: "recording-1",
        pageUrl: "https://customer.example/checkout",
        startedAt: STARTED_AT,
        maxDurationSeconds: 300,
      });
      await writer.appendEvents([{ type: 2, timestamp: STARTED_AT + 1 }]);
      writer.close();
      await readHeldNarrated(await open(indexedDB, sessionStorage), now, true);

      // A later load, in any tab.
      const held = await readHeldNarrated(await open(indexedDB), now, false);

      if (held.outcome !== "unsent") throw new Error("Nothing was offered.");
      expect(held.stoppedByItself).toBe(true);
    });

    it("leaves a Recording another tab is making alone", async () => {
      const store = await leftByAnEarlierPage(() => Promise.resolve());

      expect(await readHeldNarrated(store, now, true)).toEqual({
        outcome: "nothing",
      });
      const reading = await store.read();
      expect(reading.ok && reading.recording?.state).toBe("recording");
    });
  });
});

describe("readHeldNarrated in another tab", () => {
  const recordingOne = {
    recordingId: "recording-1",
    pageUrl: "https://customer.example/checkout",
    startedAt: STARTED_AT,
    maxDurationSeconds: 300,
  };

  // A page that begins a Recording and keeps living, in a tab of its own.
  async function recordingPage(
    indexedDB: IDBFactory,
    origin: ReturnType<typeof originLocks>,
    sessionStorage: Storage = tabStorage(),
  ) {
    const page = origin.forPage();
    const writer = await open(indexedDB, sessionStorage, page.locks);
    await writer.begin(recordingOne);
    await writer.appendEvents([{ type: 3, timestamp: STARTED_AT + 20_000 }]);
    writer.close();
    return page;
  }

  it("does nothing while the tab that is recording is live", async () => {
    const indexedDB = new IDBFactory();
    const origin = originLocks();
    await recordingPage(indexedDB, origin);

    const store = await open(indexedDB, null, origin.forPage().locks);

    expect(await readHeldNarrated(store, now, false)).toEqual({
      outcome: "nothing",
    });
    const reading = await store.read();
    expect(reading.ok && reading.recording?.state).toBe("recording");
  });

  it("offers as stopped by itself, never resumed, a Recording whose tab is gone with no clean unload", async () => {
    const indexedDB = new IDBFactory();
    const origin = originLocks();
    const recording = await recordingPage(indexedDB, origin);
    recording.gone();

    const store = await open(indexedDB, null, origin.forPage().locks);
    const held = await readHeldNarrated(store, now, false);

    if (held.outcome !== "unsent") throw new Error("Nothing was offered.");
    expect(held.stoppedByItself).toBe(true);
    expect(held.take.durationMs).toBe(20_000);
  });

  it("resumes in the tab that was recording once its previous page lets go", async () => {
    const indexedDB = new IDBFactory();
    const origin = originLocks();
    const sessionStorage = tabStorage();
    const previous = await recordingPage(indexedDB, origin, sessionStorage);
    // The previous page unloads a moment after the next one asks.
    setTimeout(() => previous.gone(), 50);

    const store = await open(indexedDB, sessionStorage, origin.forPage().locks);
    const held = await readHeldNarrated(store, now, false);

    expect(held.outcome).toBe("resume");
  });

  it("offers a stopped Recording in one tab at a time, and lets go once it is erased", async () => {
    const indexedDB = new IDBFactory();
    const origin = originLocks();
    const recording = await recordingPage(indexedDB, origin);
    const writer = await open(indexedDB, null, recording.locks);
    await writer.stop(STARTED_AT + 20_000);
    recording.gone();

    const first = await readHeldNarrated(
      await open(indexedDB, null, origin.forPage().locks),
      now,
      false,
    );
    const second = await readHeldNarrated(
      await open(indexedDB, null, origin.forPage().locks),
      now,
      false,
    );

    if (first.outcome !== "unsent") throw new Error("Nothing was offered.");
    expect(second).toEqual({ outcome: "nothing" });
    await first.take.kept.erase();
    expect(origin.isHeld()).toBe(false);
  });

  it("uploads in one tab at a time a Recording whose send was requested", async () => {
    const indexedDB = new IDBFactory();
    const origin = originLocks();
    const recording = await recordingPage(indexedDB, origin);
    const writer = await open(indexedDB, null, recording.locks);
    await writer.stop(STARTED_AT + 20_000);
    await writer.requestSend();
    recording.gone();

    const first = await readHeldNarrated(
      await open(indexedDB, null, origin.forPage().locks),
      now,
      false,
    );
    const second = await readHeldNarrated(
      await open(indexedDB, null, origin.forPage().locks),
      now,
      false,
    );

    expect(first.outcome).toBe("resumeUpload");
    expect(second).toEqual({ outcome: "nothing" });
  });

  it("lets another tab take a Recording it does not act on", async () => {
    const indexedDB = new IDBFactory();
    const origin = originLocks();
    const unreadable = await open(
      new IDBFactory(),
      null,
      origin.forPage().locks,
    );
    await unreadable.claimLive(0);

    await readHeldNarrated(unreadable, now, false);

    expect(origin.isHeld()).toBe(false);
    void indexedDB;
  });
});
