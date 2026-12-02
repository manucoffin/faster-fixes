import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";

import { openNarratedStore } from "./narrated-store.js";
import { readNarratedTake } from "./narrated-take.js";

const STARTED_AT = 1_800_000_000_000;

async function gunzipJson(blob: Blob) {
  const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text()) as unknown;
}

// A store as another page left it: nothing of the capture is in memory.
async function storeHolding({
  stop,
  audio = true,
}: {
  stop: number | null;
  audio?: boolean;
}) {
  const indexedDB = new IDBFactory();
  const environment = {
    indexedDB,
    localStorage: null,
    sessionStorage: null,
    now: () => STARTED_AT + 60_000,
    page: new EventTarget(),
  };
  const writer = await openNarratedStore(environment);
  if (!writer) throw new Error("The store did not open.");
  await writer.begin({
    recordingId: "recording-1",
    pageUrl: "https://customer.example/checkout",
    startedAt: STARTED_AT,
    maxDurationSeconds: 300,
  });
  await writer.appendEvents([{ type: 4, timestamp: STARTED_AT }]);
  await writer.appendEvents([{ type: 2, timestamp: STARTED_AT + 1 }]);
  if (audio) {
    // Segment 1 is written first: the take still lists segment 0 first.
    await writer.appendAudio({
      segment: 1,
      contentType: "audio/ogg;codecs=opus",
      startedAt: STARTED_AT + 20_000,
      durationMs: 9_000,
      bytes: new Uint8Array([3]),
    });
    await writer.appendAudio({
      segment: 0,
      contentType: "audio/webm;codecs=opus",
      startedAt: STARTED_AT,
      durationMs: 12_000,
      bytes: new Uint8Array([1, 2]),
    });
  }
  await writer.writeTrail({ console: [], network: [] });
  await writer.writeNote("The total is wrong.");
  if (stop !== null) await writer.stop(stop);
  writer.close();

  const reader = await openNarratedStore(environment);
  if (!reader) throw new Error("The store did not reopen.");
  return reader;
}

describe("readNarratedTake", () => {
  it("builds a take from the store alone, its audio in segment order", async () => {
    const store = await storeHolding({ stop: STARTED_AT + 25_000 });

    const take = await readNarratedTake(store, {
      emptyContentType: "audio/webm",
    });

    expect(take).toMatchObject({
      recordingId: "recording-1",
      pageUrl: "https://customer.example/checkout",
      startedAt: STARTED_AT,
      durationMs: 25_000,
    });
    expect(take?.audio).toEqual([
      {
        bytes: new Uint8Array([1, 2]),
        contentType: "audio/webm;codecs=opus",
        startedAt: STARTED_AT,
        durationMs: 12_000,
      },
      {
        bytes: new Uint8Array([3]),
        contentType: "audio/ogg;codecs=opus",
        startedAt: STARTED_AT + 20_000,
        // Never past the stop.
        durationMs: 5_000,
      },
    ]);
    expect(take?.trail()).toEqual({ console: [], network: [] });
    if (!take) throw new Error("No take");
    expect(await gunzipJson(take.events)).toEqual([
      { type: 4, timestamp: STARTED_AT },
      { type: 2, timestamp: STARTED_AT + 1 },
    ]);
  });

  it("sends one empty segment over the whole take when it holds no audio", async () => {
    const store = await storeHolding({ stop: STARTED_AT + 40, audio: false });

    const take = await readNarratedTake(store, {
      emptyContentType: "audio/webm",
    });

    expect(take?.audio).toEqual([
      {
        bytes: new Uint8Array(),
        contentType: "audio/webm",
        startedAt: STARTED_AT,
        durationMs: 40,
      },
    ]);
  });

  it("reads nothing while the Recording has not stopped", async () => {
    const store = await storeHolding({ stop: null });

    expect(
      await readNarratedTake(store, { emptyContentType: "audio/webm" }),
    ).toBeNull();
  });

  it("keeps a handle that writes the note, requests the send and erases", async () => {
    const store = await storeHolding({ stop: STARTED_AT + 25_000 });
    const take = await readNarratedTake(store, {
      emptyContentType: "audio/webm",
    });
    if (!take) throw new Error("No take");

    expect(await take.kept.writeNote("Fixed note.")).toBe(true);
    expect(await take.kept.requestSend()).toBe(true);
    const reading = await store.read();
    expect(reading.ok && reading.recording).toMatchObject({
      note: "Fixed note.",
      state: "sendRequested",
    });

    await take.kept.erase();
    expect(await store.read()).toEqual({ ok: true, recording: null });
  });
});
