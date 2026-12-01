import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";

import { readHeldNarrated } from "./narrated-held.js";
import { openNarratedStore } from "./narrated-store.js";
import type { NarratedStore } from "./narrated-store.js";

const STARTED_AT = 1_800_000_000_000;

function environment(indexedDB: IDBFactory) {
  return {
    indexedDB,
    localStorage: null,
    sessionStorage: null,
    now: () => STARTED_AT + 60_000,
    page: new EventTarget(),
  };
}

async function open(indexedDB: IDBFactory) {
  const store = await openNarratedStore(environment(indexedDB));
  if (!store) throw new Error("The store did not open.");
  return store;
}

// What an earlier page left: the next load opens the store afresh.
async function leftByAnEarlierPage(
  write: (store: NarratedStore) => Promise<unknown>,
) {
  const indexedDB = new IDBFactory();
  const writer = await open(indexedDB);
  await writer.begin({
    recordingId: "recording-1",
    pageUrl: "https://customer.example/checkout",
    startedAt: STARTED_AT,
    maxDurationSeconds: 300,
  });
  await writer.appendEvents([{ type: 2, timestamp: STARTED_AT + 1 }]);
  await write(writer);
  writer.close();
  return open(indexedDB);
}

const now = () => STARTED_AT + 60_000;

describe("readHeldNarrated", () => {
  it("offers a Recording stopped and left unsent, with its note, as a take", async () => {
    const store = await leftByAnEarlierPage(async (writer) => {
      await writer.writeNote("The total is wrong.");
      await writer.stop(STARTED_AT + 12_000);
    });

    const held = await readHeldNarrated(store, now);

    if (held.outcome !== "unsent") throw new Error("Nothing was offered.");
    expect(held.note).toBe("The total is wrong.");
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
    const held = await readHeldNarrated(store, now);
    if (held.outcome !== "unsent") throw new Error("Nothing was offered.");

    await held.take.kept.erase();

    const reading = await store.read();
    expect(reading).toEqual({ ok: true, recording: null });
  });

  it("offers nothing when the origin holds nothing", async () => {
    const store = await open(new IDBFactory());

    expect(await readHeldNarrated(store, now)).toEqual({ outcome: "nothing" });
  });

  it("offers nothing, yet, for a Recording still in progress", async () => {
    const store = await leftByAnEarlierPage(() => Promise.resolve());

    expect(await readHeldNarrated(store, now)).toEqual({ outcome: "nothing" });
  });

  it("offers nothing when the store cannot be read, and throws nothing", async () => {
    const store = await open(new IDBFactory());
    const unreadable: NarratedStore = {
      ...store,
      read: () => Promise.resolve({ ok: false }),
    };

    expect(await readHeldNarrated(unreadable, now)).toEqual({
      outcome: "nothing",
    });
  });
});
