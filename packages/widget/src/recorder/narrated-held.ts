// What the Widget finds on the origin at mount: the decision at load, applied
// to what the store holds, answered in the recorder contract's terms.
import type { NarratedHeld } from "./contract.js";
import { isMicrophoneBlocked } from "./microphone-policy.js";
import type { PolicyDocument } from "./microphone-policy.js";
import { resumeNarratedRecording } from "./narrated-capture.js";
import { decideNarratedLoad } from "./narrated-load.js";
import { openWindowNarratedStore } from "./narrated-store.js";
import type { NarratedStore } from "./narrated-store.js";
import { stopNarratedByItself, toNarratedTake } from "./narrated-take.js";

// A take that holds no audio has no recorder to name its type: the server
// takes an empty one.
const EMPTY_CONTENT_TYPE = "";

/**
 * Reads the Recording `store` holds and decides what it becomes at this load.
 * On a page whose policy blocks the microphone, a Recording that would resume
 * stops there instead, the microphone never requested. The store is handed to
 * the take it answers with, and closed otherwise. Never rejects: a store that
 * cannot be read holds `nothing`.
 */
export async function readHeldNarrated(
  store: NarratedStore,
  now: () => number,
  microphoneBlocked: boolean,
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
  if (decision === "resume" && recording && !microphoneBlocked) {
    // The store is handed to the capture, which closes it with the take.
    return {
      outcome: "resume",
      resume: (page, options) =>
        resumeNarratedRecording(store, recording, page, options),
    };
  }
  // Only in the tab that was recording until #560 tells a tab that is gone
  // from one still recording: another tab must not stop a live Recording.
  if (
    recording &&
    store.isRecordingTab() &&
    (decision === "resume" || decision === "stoppedByItself")
  ) {
    const take = await stopNarratedByItself(store, recording, {
      emptyContentType: EMPTY_CONTENT_TYPE,
    });
    if (take) {
      return {
        outcome: "unsent",
        take,
        note: recording.note,
        stoppedByItself: true,
      };
    }
  }
  if (decision === "unsent" && recording) {
    const take = await toNarratedTake(store, recording, {
      emptyContentType: EMPTY_CONTENT_TYPE,
    });
    if (take) {
      return {
        outcome: "unsent",
        take,
        note: recording.note,
        stoppedByItself: recording.stoppedByItself === true,
      };
    }
  }
  // Not yet limited to one tab: the liveness of other tabs comes with #560,
  // and the server settles a second send of the same identifier.
  if (decision === "resumeUpload" && recording) {
    const take = await toNarratedTake(store, recording, {
      emptyContentType: EMPTY_CONTENT_TYPE,
    });
    if (take) return { outcome: "resumeUpload", take, note: recording.note };
  }
  store.close();
  return { outcome: "nothing" };
}

/** `readHeldNarrated` over the page's own store. */
export async function readHeldNarratedRecording(): Promise<NarratedHeld> {
  const store = await openWindowNarratedStore();
  if (!store) return { outcome: "nothing" };
  return readHeldNarrated(
    store,
    Date.now,
    isMicrophoneBlocked(document as PolicyDocument),
  );
}
