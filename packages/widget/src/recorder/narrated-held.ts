// What the Widget finds on the origin at mount: the decision at load, applied
// to what the store holds, answered in the recorder contract's terms.
import type { NarratedHeld } from "./contract.js";
import { resumeNarratedRecording } from "./narrated-capture.js";
import { decideNarratedLoad } from "./narrated-load.js";
import { openWindowNarratedStore } from "./narrated-store.js";
import type { NarratedStore } from "./narrated-store.js";
import { toNarratedTake } from "./narrated-take.js";

// A take that holds no audio has no recorder to name its type: the server
// takes an empty one.
const EMPTY_CONTENT_TYPE = "";

/**
 * Reads the Recording `store` holds and decides what it becomes at this load.
 * The store is handed to the take it answers with, and closed otherwise.
 * Never rejects: a store that cannot be read holds `nothing`.
 */
export async function readHeldNarrated(
  store: NarratedStore,
  now: () => number,
): Promise<NarratedHeld> {
  const reading = await store.read();
  const recording = reading.ok ? reading.recording : null;
  const decision = decideNarratedLoad({
    stored: recording,
    now: now(),
    isRecordingTab: store.isRecordingTab(),
    // Not known yet: the liveness of other tabs comes with #560.
    liveElsewhere: false,
  });
  if (decision === "resume" && recording) {
    // The store is handed to the capture, which closes it with the take.
    return {
      outcome: "resume",
      resume: (page, options) =>
        resumeNarratedRecording(store, recording, page, options),
    };
  }
  if (decision === "unsent" && recording) {
    const take = await toNarratedTake(store, recording, {
      emptyContentType: EMPTY_CONTENT_TYPE,
    });
    if (take) return { outcome: "unsent", take, note: recording.note };
  }
  store.close();
  return { outcome: "nothing" };
}

/** `readHeldNarrated` over the page's own store. */
export async function readHeldNarratedRecording(): Promise<NarratedHeld> {
  const store = await openWindowNarratedStore();
  if (!store) return { outcome: "nothing" };
  return readHeldNarrated(store, Date.now);
}
