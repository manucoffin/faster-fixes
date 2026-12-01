// A stopped narrated Recording, read back from the origin's local store. Needs
// no capture in memory: a take offered at a later load is read the same way.
import type { DiagnosticTrail } from "@fasterfixes/core";

import type { NarratedAudio, NarratedKept, NarratedTake } from "./contract.js";
import { narratedStoppedByItselfAt } from "./narrated-load.js";
import type {
  NarratedStore,
  StoredNarratedRecording,
} from "./narrated-store.js";
import { gzipEvents } from "./recording-file.js";

// The last take's erase. A new Recording waits for it: the store holds one
// Recording per origin, and a late erase would wipe the new one.
let pendingErase: Promise<unknown> = Promise.resolve();

/** Resolves once the last take's erase is done. */
export function afterPendingErase() {
  return pendingErase;
}

/** Erases the store once, after every write already queued. */
export function eraser(store: NarratedStore, writes: () => Promise<unknown>) {
  let erasing: Promise<void> | null = null;
  return () => {
    erasing ??= writes()
      .then(() => store.erase())
      .then(() => store.close());
    pendingErase = erasing;
    return erasing;
  };
}

/** The handle a take keeps on the store, with nothing more to flush. */
export function keepNarrated(store: NarratedStore): NarratedKept {
  // One after the other, so the last note typed is the one kept.
  let noteWrite = Promise.resolve(true);
  return {
    writeNote: (note) =>
      (noteWrite = noteWrite.then(() => store.writeNote(note))),
    requestSend: () => store.requestSend(),
    erase: eraser(store, () => noteWrite),
  };
}

/**
 * Reads the stopped Recording the store holds as a take, its audio in segment
 * order. `trail` and `kept` default to the stored Trail and a handle on the
 * store; `emptyContentType` labels the one empty segment of a take that holds
 * no audio. `null` when nothing stopped is held or it cannot be read.
 */
export async function readNarratedTake(
  store: NarratedStore,
  options: TakeOptions,
): Promise<NarratedTake | null> {
  const reading = await store.read();
  if (!reading.ok || !reading.recording) return null;
  return toNarratedTake(store, reading.recording, options);
}

type TakeOptions = {
  emptyContentType: string;
  trail?: () => DiagnosticTrail | null;
  kept?: NarratedKept;
};

/** As `readNarratedTake`, from a Recording already read. */
export async function toNarratedTake(
  store: NarratedStore,
  recording: StoredNarratedRecording,
  { emptyContentType, trail, kept }: TakeOptions,
): Promise<NarratedTake | null> {
  const { startedAt, stoppedAt } = recording;
  if (stoppedAt === null) return null;
  const durationMs = stoppedAt - startedAt;
  const audio = recording.audio.map(
    (segment): NarratedAudio => ({
      bytes: segment.bytes,
      contentType: segment.contentType,
      startedAt: segment.startedAt,
      durationMs: Math.min(
        segment.durationMs,
        Math.max(0, stoppedAt - segment.startedAt),
      ),
    }),
  );
  // A take stopped within a few tens of milliseconds holds no audio yet: it
  // is sent as one empty segment, as the server takes it.
  if (audio.length === 0) {
    audio.push({
      bytes: new Uint8Array(),
      contentType: emptyContentType,
      startedAt,
      durationMs,
    });
  }
  let events: Blob;
  try {
    events = await gzipEvents(recording.events);
  } catch {
    return null;
  }
  return {
    recordingId: recording.recordingId,
    pageUrl: recording.pageUrl,
    events,
    startedAt,
    durationMs,
    audio,
    trail: trail ?? (() => recording.trail),
    kept: kept ?? keepNarrated(store),
  };
}

/**
 * Stops a Recording that could not go on after a page load at the last
 * instant it captured, and reads it as a take to offer. Kept as a take even
 * when the stop cannot be written: what was captured can still be sent.
 */
export async function stopNarratedByItself(
  store: NarratedStore,
  recording: StoredNarratedRecording,
  options: TakeOptions,
): Promise<NarratedTake | null> {
  const stoppedAt = narratedStoppedByItselfAt(recording);
  await store.stop(stoppedAt, true);
  return toNarratedTake(store, { ...recording, stoppedAt }, options);
}
