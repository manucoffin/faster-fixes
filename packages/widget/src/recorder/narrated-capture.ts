import type {
  NarratedCapture,
  NarratedReopenOptions,
  NarratedResumeOptions,
  NarratedStart,
  NarratedStartOptions,
  PageRecording,
} from "./contract.js";
import { isMicrophoneBlocked } from "./microphone-policy.js";
import type { PolicyDocument } from "./microphone-policy.js";
import { captureNarratedPage } from "./narrated-page-capture.js";
import type { NarratedPageCapture } from "./narrated-page-capture.js";
import { openWindowNarratedStore } from "./narrated-store.js";
import type {
  NarratedStore,
  StoredNarratedRecording,
} from "./narrated-store.js";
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

// The microphone reopens in 0.1 to 0.6 s on Chrome and Safari (#503): well
// past that, the browser is asking the Reviewer.
const MICROPHONE_PAUSED_AFTER_MS = 1_500;

function release(stream: MediaStream) {
  stream.getTracks().forEach((track) => track.stop());
}

/**
 * Asks for the microphone again for the capture `capture()` names, with no
 * gesture, and records its answer as the next segment. Each call supersedes
 * the one before: a late answer to an earlier call is released.
 */
function voiceReopener(
  capture: () => NarratedPageCapture | null,
  { onVoiceResumed, onVoicePaused }: NarratedReopenOptions,
) {
  let attempt = 0;
  let pausedTimer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    attempt += 1;
    const current = attempt;
    clearTimeout(pausedTimer);
    // Firefox asks again at each load when the first answer was not
    // remembered, while the permission still reads `granted`: no answer yet
    // is a state, not a refusal.
    pausedTimer = setTimeout(onVoicePaused, MICROPHONE_PAUSED_AFTER_MS);
    void requestMicrophone().then((microphone) => {
      const reopened = capture();
      if (current !== attempt || !reopened) {
        if (microphone.outcome === "granted") release(microphone.stream);
        return;
      }
      clearTimeout(pausedTimer);
      const voice =
        microphone.outcome === "granted"
          ? startNarratedVoice({
              stream: microphone.stream,
              segment: reopened.nextSegment(),
              now: Date.now,
            })
          : null;
      // Released by `startNarratedVoice` when its recorder cannot start.
      if (!voice) reopened.stopByItself();
      else if (reopened.attachVoice(voice)) onVoiceResumed();
    });
  };
}

/**
 * Requests the microphone while the config read again on "Start recording"
 * settles, then records the voice as the Recording's first segment and the
 * page through `page`'s rrweb instance, until `stop` or `discard`. Everything
 * is written to the origin's local store as it is produced, and the take is
 * read back from it at the stop. Never throws: a failure releases the
 * microphone and erases the store. A page restored from the back/forward
 * cache goes on as a resumed one: the voice is asked for again, with no
 * gesture, and a Recording that cannot go on is stopped by itself.
 */
export async function startNarratedRecording(
  page: PageRecording,
  {
    onFailure,
    onLimit,
    offer,
    diagnostics,
    onVoiceResumed,
    onVoicePaused,
    onStoppedByItself,
  }: NarratedStartOptions,
): Promise<NarratedStart> {
  // Never prompts on a site that denies the microphone.
  if (isMicrophoneBlocked(document as PolicyDocument)) {
    return { outcome: "blocked" };
  }
  await afterPendingErase();
  // Opened before the microphone: a store that cannot open never prompts.
  const opened = await openWindowNarratedStore();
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

  let capture: NarratedPageCapture | null = null;
  const reopenVoice = voiceReopener(() => capture, {
    onVoiceResumed,
    onVoicePaused,
  });
  capture = captureNarratedPage({
    store,
    page,
    recording,
    diagnostics,
    onLimit,
    onFailure,
    onStoppedByItself,
    onRestored: reopenVoice,
    now: Date.now,
  });
  if (!capture) {
    voice.discard();
    return { outcome: "failed" };
  }
  capture.attachVoice(voice);
  return { outcome: "started", capture: toCapture(capture) };
}

function toCapture({
  startedAt,
  timeLeftSeconds,
  stop,
  discard,
}: NarratedCapture): NarratedCapture {
  return { startedAt, timeLeftSeconds, stop, discard };
}

/**
 * Goes on with the Recording `stored` holds after a full page load: the page
 * is recorded at once, starting with a full snapshot, and the voice joins as
 * the next segment once the microphone answers, with no gesture; while the
 * browser is still asking, the Recording goes on without voice. A microphone
 * refused or failing, or a recorder that cannot start, stops the Recording by
 * itself. `null` when the page cannot be recorded; the Recording stays on the
 * origin. The caller checks the site's microphone policy first.
 */
export function resumeNarratedRecording(
  store: NarratedStore,
  stored: StoredNarratedRecording,
  page: PageRecording,
  {
    onFailure,
    onLimit,
    onVoiceResumed,
    onVoicePaused,
    onStoppedByItself,
  }: NarratedResumeOptions,
): NarratedCapture | null {
  const { recordingId, pageUrl, startedAt, maxDurationSeconds } = stored;
  let capture: NarratedPageCapture | null = null;
  const reopenVoice = voiceReopener(() => capture, {
    onVoiceResumed,
    onVoicePaused,
  });
  capture = captureNarratedPage({
    store,
    page,
    recording: { recordingId, pageUrl, startedAt, maxDurationSeconds },
    // One ceiling for the whole Recording: what earlier pages left counts.
    held: stored,
    // The stored Trail is left as it is.
    diagnostics: null,
    onLimit,
    onFailure,
    onStoppedByItself,
    onRestored: reopenVoice,
    now: Date.now,
  });
  if (!capture) {
    store.close();
    return null;
  }
  reopenVoice();
  return toCapture(capture);
}
