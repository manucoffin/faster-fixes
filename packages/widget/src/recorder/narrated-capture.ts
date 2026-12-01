import type {
  NarratedStart,
  NarratedStartOptions,
  PageRecording,
} from "./contract.js";
import { isMicrophoneBlocked } from "./microphone-policy.js";
import type { PolicyDocument } from "./microphone-policy.js";
import { captureNarratedPage } from "./narrated-page-capture.js";
import { openNarratedStore } from "./narrated-store.js";
import type { NarratedStore } from "./narrated-store.js";
import { afterPendingErase } from "./narrated-take.js";
import { startNarratedVoice } from "./narrated-voice.js";

type Microphone =
  | { outcome: "granted"; stream: MediaStream }
  | { outcome: "refused" | "blocked" | "failed" };

async function requestMicrophone(): Promise<Microphone> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1 },
    });
    return { outcome: "granted", stream };
  } catch (error) {
    if (!(error instanceof DOMException)) return { outcome: "failed" };
    // The Reviewer's answer, given now or remembered by the browser.
    if (error.name === "NotAllowedError") return { outcome: "refused" };
    // Firefox's answer to a policy that denies the microphone.
    if (error.name === "SecurityError") return { outcome: "blocked" };
    return { outcome: "failed" };
  }
}

function release(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

function readLocalStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function openStore() {
  try {
    return await openNarratedStore({
      indexedDB: window.indexedDB,
      localStorage: readLocalStorage(),
      now: Date.now,
      page: window,
    });
  } catch {
    return null;
  }
}

/**
 * Requests the microphone while the config read again on "Start recording"
 * settles, then records the voice as the Recording's first segment and the
 * page through `page`'s rrweb instance, until `stop` or `discard`. Everything
 * is written to the origin's local store as it is produced, and the take is
 * read back from it at the stop. Never throws: a failure releases the
 * microphone and erases the store.
 */
export async function startNarratedRecording(
  page: PageRecording,
  { onFailure, onLimit, offer, diagnostics }: NarratedStartOptions,
): Promise<NarratedStart> {
  // Never prompts on a site that denies the microphone.
  if (isMicrophoneBlocked(document as PolicyDocument)) {
    return { outcome: "blocked" };
  }
  await afterPendingErase();
  // Opened before the microphone: a store that cannot open never prompts.
  const opened = await openStore();
  if (!opened) return { outcome: "failed" };
  const store: NarratedStore = opened;
  // The config read again on "Start recording" decides before anything is
  // recorded: a server that no longer offers it never gets a Recording.
  const [microphone, offered] = await Promise.all([requestMicrophone(), offer]);
  if (!offered) {
    if (microphone.outcome === "granted") release(microphone.stream);
    store.close();
    return { outcome: "withdrawn" };
  }
  if (microphone.outcome !== "granted") {
    store.close();
    return { outcome: microphone.outcome };
  }

  // The first segment's recorder starts the Recording's clock, so its voice
  // and its first events share an instant.
  const voice = startNarratedVoice({
    stream: microphone.stream,
    segment: 0,
    now: Date.now,
  });
  if (!voice) {
    // As a begun Recording would be: what an earlier one left is replaced.
    void store.erase().then(() => store.close());
    return { outcome: "failed" };
  }
  const recording = {
    recordingId: crypto.randomUUID(),
    pageUrl: window.location.href,
    startedAt: voice.startedAt,
    maxDurationSeconds: offered.maxDurationSeconds,
  };
  if (!(await store.begin(recording))) {
    voice.discard();
    store.close();
    return { outcome: "failed" };
  }

  const capture = captureNarratedPage({
    store,
    page,
    recording,
    diagnostics,
    onLimit,
    onFailure,
    now: Date.now,
  });
  if (!capture) {
    voice.discard();
    return { outcome: "failed" };
  }
  capture.attachVoice(voice);
  return {
    outcome: "started",
    capture: {
      startedAt: capture.startedAt,
      timeLeftSeconds: capture.timeLeftSeconds,
      stop: capture.stop,
      discard: capture.discard,
    },
  };
}
