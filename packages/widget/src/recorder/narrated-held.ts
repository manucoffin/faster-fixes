// What the Widget finds on the origin at mount: the decision at load, applied
// to what the store holds, answered in the recorder contract's terms.
import type { NarratedHeld } from "./contract.js";
import { isMicrophoneBlocked } from "./microphone-policy.js";
import type { PolicyDocument } from "./microphone-policy.js";
import { resumeNarratedRecording } from "./narrated-capture.js";
import { decideNarratedLoad } from "./narrated-load.js";
import { openWindowNarratedStore } from "./narrated-store.js";
import type {
  NarratedStore,
  StoredNarratedRecording,
} from "./narrated-store.js";
import { stopNarratedByItself, toNarratedTake } from "./narrated-take.js";

// A take that holds no audio has no recorder to name its type: the server
// takes an empty one.
const EMPTY_CONTENT_TYPE = "";

// How long the tab that was recording waits for its previous page to let go
// of the Recording: a page that unloads lets go a moment later.
const RECORDING_TAB_WAIT_MS = 2_000;

/**
 * Whether another page holds the Recording. Where the browser cannot tell, a
 * Recording still recording elsewhere may be live, so it is left alone, and
 * one already stopped is offered here as well: the server settles a second
 * send of the same identifier.
 */
async function isLiveElsewhere(
  store: NarratedStore,
  recording: StoredNarratedRecording | null,
  isRecordingTab: boolean,
) {
  if (!recording) return false;
  const live = await store.claimLive(
    isRecordingTab ? RECORDING_TAB_WAIT_MS : 0,
  );
  if (live === null) return recording.state === "recording" && !isRecordingTab;
  return !live;
}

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
  const isRecordingTab = store.isRecordingTab();
  const decision = decideNarratedLoad({
    stored: recording,
    now: now(),
    isRecordingTab,
    liveElsewhere: await isLiveElsewhere(store, recording, isRecordingTab),
  });
  if (decision === "resume" && recording && !microphoneBlocked) {
    // The store is handed to the capture, which closes it with the take.
    return {
      outcome: "resume",
      resume: (page, options) =>
        resumeNarratedRecording(store, recording, page, options),
    };
  }
  if (recording && (decision === "resume" || decision === "stoppedByItself")) {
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
  if (decision === "resumeUpload" && recording) {
    const take = await toNarratedTake(store, recording, {
      emptyContentType: EMPTY_CONTENT_TYPE,
    });
    if (take) return { outcome: "resumeUpload", take, note: recording.note };
  }
  // Nothing acted on here: another tab may take it.
  store.releaseLive();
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
