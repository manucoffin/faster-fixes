// What a narrated Recording keeps on the customer's origin while it is made,
// and the single owner of it (ADR-0027). It lives in the recorder file only.
// Every operation opens its own IndexedDB connection and closes it, and open
// writes are aborted on `pagehide`: Safari once locked IndexedDB for good
// without both. The events an aborted write carried, and the Diagnostic Trail
// handed over as the page goes away, pass through `localStorage` instead, and
// join the store at the next open.
import type { DiagnosticTrail } from "@fasterfixes/core";

import { markNarratedRecordingWaiting } from "../narrated-marker.js";
import { narratedLiveness } from "./narrated-liveness.js";

const DATABASE_NAME = "fasterfixes-narrated-recording";
const DATABASE_VERSION = 1;
const RECORDING_STORE = "recording";
const EVENTS_STORE = "events";
const AUDIO_STORE = "audio";
const ALL_STORES = [RECORDING_STORE, EVENTS_STORE, AUDIO_STORE];
// At most one Recording per origin, so its row has a fixed key.
const CURRENT_KEY = "current";
const TAIL_KEY = "fasterfixes-narrated-recording-tail";
const TRAIL_TAIL_KEY = "fasterfixes-narrated-recording-trail";
// In session storage: it lives with the tab, through loads, reloads, back and
// forward, and dies with it. It names the Recording this tab was making.
const TAB_KEY = "fasterfixes-narrated-recording-tab";

export const NARRATED_STORE_LIFETIME_MS = 24 * 60 * 60 * 1000;

export type NarratedState = "recording" | "stopped" | "sendRequested";

/** What is known of a Recording the moment it starts. */
export type NarratedStoreStart = {
  recordingId: string;
  /** The page where the Recording started. */
  pageUrl: string;
  /** Wall-clock milliseconds. */
  startedAt: number;
  /** As read from the config at the start. */
  maxDurationSeconds: number;
};

type RecordingRow = NarratedStoreStart & {
  state: NarratedState;
  stoppedAt: number | null;
  note: string;
  trail: DiagnosticTrail | null;
  /**
   * Set when the Recording could not go on after a page load and was stopped
   * at the last instant it captured. Absent on rows written before it.
   */
  stoppedByItself?: boolean;
};

type EventsRow = { recordingId: string; events: unknown[] };

/** A piece of an audio segment, as `MediaRecorder` hands it over. */
export type NarratedAudioChunk = {
  /** The page session it was recorded in, from 0. */
  segment: number;
  contentType: string;
  /** When the segment started, on the Recording's clock. */
  startedAt: number;
  /** The segment's duration so far: the last chunk written gives it. */
  durationMs: number;
  bytes: Uint8Array;
};

type AudioRow = Omit<NarratedAudioChunk, "bytes"> & {
  recordingId: string;
  bytes: ArrayBuffer;
};

export type StoredAudioSegment = Omit<NarratedAudioChunk, "bytes"> & {
  bytes: Uint8Array<ArrayBuffer>;
};

export type StoredNarratedRecording = RecordingRow & {
  events: unknown[];
  /** In segment order. */
  audio: StoredAudioSegment[];
};

/** `ok: false` when the store could not be read. */
export type NarratedStoreReading =
  | { ok: true; recording: StoredNarratedRecording | null }
  | { ok: false };

/**
 * Every write resolves to `false` when nothing was written: the store failed,
 * no Recording is held, or the state would move backwards. Never rejects.
 */
export type NarratedStore = {
  /** Replaces whatever an earlier Recording left. */
  begin: (start: NarratedStoreStart) => Promise<boolean>;
  appendEvents: (events: unknown[]) => Promise<boolean>;
  appendAudio: (chunk: NarratedAudioChunk) => Promise<boolean>;
  writeTrail: (trail: DiagnosticTrail | null) => Promise<boolean>;
  writeNote: (note: string) => Promise<boolean>;
  /** `byItself`: it could not go on after a page load. */
  stop: (stoppedAt: number, byItself?: boolean) => Promise<boolean>;
  requestSend: () => Promise<boolean>;
  read: () => Promise<NarratedStoreReading>;
  erase: () => Promise<boolean>;
  /** Whether this tab was making the held Recording. */
  isRecordingTab: () => boolean;
  /**
   * Holds the Recording for this page, so no other tab resumes, offers or
   * uploads it, until it is erased or the page goes away. `true` when this
   * page holds it, `false` when another page does, `null` when the browser
   * cannot tell. `waitMs` is how long to wait for another page to let go.
   */
  claimLive: (waitMs: number) => Promise<boolean | null>;
  /** Lets another tab take the Recording. */
  releaseLive: () => void;
  /** Stops watching the page. The data stays. */
  close: () => void;
};

export type NarratedStoreEnvironment = {
  indexedDB: IDBFactory;
  /** `null` where the page cannot reach it. */
  localStorage: Storage | null;
  /** `null` where the page cannot reach it. */
  sessionStorage: Storage | null;
  now: () => number;
  /** Where `pagehide` and `pageshow` fire: the window. */
  page: EventTarget;
  /** The origin's Web Locks; absent or `null` where the page has none. */
  locks?: LockManager | null;
};

type Tail = { recordingId: string; events: unknown[] };

type TrailTail = { recordingId: string; trail: DiagnosticTrail };

function isTrail(value: unknown): value is DiagnosticTrail {
  return (
    typeof value === "object" &&
    value !== null &&
    "console" in value &&
    Array.isArray(value.console) &&
    "network" in value &&
    Array.isArray(value.network)
  );
}

type Outcome<T> = { ok: true; value: T } | { ok: false };

function openDatabase(factory: IDBFactory) {
  return new Promise<IDBDatabase | null>((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(DATABASE_NAME, DATABASE_VERSION);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore(RECORDING_STORE);
      database.createObjectStore(EVENTS_STORE, { autoIncrement: true });
      database.createObjectStore(AUDIO_STORE, { autoIncrement: true });
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      resolve(null);
    };
    request.onblocked = () => {
      resolve(null);
    };
  });
}

function clearAll(transaction: IDBTransaction) {
  ALL_STORES.forEach((name) => transaction.objectStore(name).clear());
}

function joinBytes(chunks: ArrayBuffer[]) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const bytes = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  chunks.forEach((chunk) => {
    bytes.set(new Uint8Array(chunk), offset);
    offset += chunk.byteLength;
  });
  return bytes;
}

function toSegments(rows: AudioRow[]) {
  const bySegment = new Map<number, AudioRow[]>();
  rows.forEach((row) => {
    bySegment.set(row.segment, [...(bySegment.get(row.segment) ?? []), row]);
  });
  return [...bySegment.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([segment, chunks]): StoredAudioSegment[] => {
      const first = chunks[0];
      const last = chunks[chunks.length - 1];
      if (!first || !last) return [];
      return [
        {
          segment,
          contentType: first.contentType,
          startedAt: first.startedAt,
          durationMs: last.durationMs,
          bytes: joinBytes(chunks.map((chunk) => chunk.bytes)),
        },
      ];
    });
}

/**
 * Opens the store: erases a Recording older than 24 hours after its start,
 * and moves the events an unload left in `localStorage` into it. Resolves to
 * `null` when the store cannot be opened. Never rejects.
 */
export async function openNarratedStore(
  environment: NarratedStoreEnvironment,
): Promise<NarratedStore | null> {
  const { indexedDB, localStorage, sessionStorage, now, page } = environment;
  const liveness = narratedLiveness(environment.locks ?? null, page);
  const openTransactions = new Set<IDBTransaction>();
  // Events whose write has not completed, so an unload can save them.
  const pendingEvents = new Map<object, unknown[]>();
  const savedToTail = new WeakSet<object>();
  // The Trail whose write has not completed, so an unload can save it.
  let pendingTrail: DiagnosticTrail | null = null;
  let currentId: string | null = null;
  let hidden = false;
  let restoring: Promise<unknown> = Promise.resolve();
  // A call, so a check after an `await` is not narrowed away by the one before.
  const isHidden = () => hidden;

  function readTail(): Tail | null {
    try {
      const raw = localStorage?.getItem(TAIL_KEY);
      if (raw === null || raw === undefined) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "recordingId" in parsed &&
        typeof parsed.recordingId === "string" &&
        "events" in parsed &&
        Array.isArray(parsed.events)
      ) {
        return { recordingId: parsed.recordingId, events: parsed.events };
      }
      return null;
    } catch {
      return null;
    }
  }

  function writeTail(tail: Tail | null) {
    try {
      if (tail) localStorage?.setItem(TAIL_KEY, JSON.stringify(tail));
      else localStorage?.removeItem(TAIL_KEY);
      return true;
    } catch {
      return false;
    }
  }

  // The Trail is written whole: the one saved last replaces the row's.
  function readTrailTail(): TrailTail | null {
    try {
      const raw = localStorage?.getItem(TRAIL_TAIL_KEY);
      if (raw === null || raw === undefined) return null;
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "recordingId" in parsed &&
        typeof parsed.recordingId === "string" &&
        "trail" in parsed &&
        isTrail(parsed.trail)
      ) {
        return { recordingId: parsed.recordingId, trail: parsed.trail };
      }
      return null;
    } catch {
      return null;
    }
  }

  function writeTrailTail(trail: DiagnosticTrail | null) {
    try {
      if (trail && currentId) {
        const tail: TrailTail = { recordingId: currentId, trail };
        localStorage?.setItem(TRAIL_TAIL_KEY, JSON.stringify(tail));
      } else localStorage?.removeItem(TRAIL_TAIL_KEY);
      return localStorage !== null;
    } catch {
      return false;
    }
  }

  // The Trail saved at an unload, when it belongs to the held Recording.
  function trailTailOf(recordingId: string) {
    const tail = readTrailTail();
    return tail?.recordingId === recordingId ? tail.trail : undefined;
  }

  function markTab(recordingId: string | null) {
    try {
      if (recordingId) sessionStorage?.setItem(TAB_KEY, recordingId);
      else sessionStorage?.removeItem(TAB_KEY);
    } catch {
      // Full or blocked storage: this tab is not recognised at the next load.
    }
  }

  function readTab() {
    try {
      return sessionStorage?.getItem(TAB_KEY) ?? null;
    } catch {
      return null;
    }
  }

  function addToTail(events: unknown[]) {
    if (!currentId || !localStorage) return false;
    const tail = readTail();
    const kept = tail?.recordingId === currentId ? tail.events : [];
    return writeTail({ recordingId: currentId, events: [...kept, ...events] });
  }

  /**
   * One operation: one connection, one transaction. `body` issues its
   * requests and returns what to resolve with once the transaction commits;
   * it aborts the transaction to resolve to a failure.
   */
  async function operate<T>(
    mode: IDBTransactionMode,
    body: (transaction: IDBTransaction) => () => T,
  ): Promise<Outcome<T>> {
    // After a return through the back/forward cache, the hide's events go
    // back in first, so the store keeps the order they were produced in.
    await restoring;
    return operateNow(mode, body);
  }

  async function operateNow<T>(
    mode: IDBTransactionMode,
    body: (transaction: IDBTransaction) => () => T,
  ): Promise<Outcome<T>> {
    if (isHidden()) return { ok: false };
    const database = await openDatabase(indexedDB);
    if (!database) return { ok: false };
    if (isHidden()) {
      database.close();
      return { ok: false };
    }
    return new Promise((resolve) => {
      let transaction: IDBTransaction;
      let result: () => T;
      try {
        transaction = database.transaction(ALL_STORES, mode);
        result = body(transaction);
      } catch {
        database.close();
        resolve({ ok: false });
        return;
      }
      openTransactions.add(transaction);
      const settle = (outcome: Outcome<T>) => {
        openTransactions.delete(transaction);
        database.close();
        resolve(outcome);
      };
      transaction.oncomplete = () => {
        settle({ ok: true, value: result() });
      };
      transaction.onabort = () => {
        settle({ ok: false });
      };
      transaction.onerror = () => {
        settle({ ok: false });
      };
    });
  }

  /** Changes the held Recording's row; fails when none is held. */
  async function update(
    change: (row: RecordingRow) => RecordingRow | null,
  ): Promise<boolean> {
    const outcome = await operate("readwrite", (transaction) => {
      const store = transaction.objectStore(RECORDING_STORE);
      const request = store.get(CURRENT_KEY);
      request.onsuccess = () => {
        const row = request.result as RecordingRow | undefined;
        const changed = row ? change(row) : null;
        if (changed) store.put(changed, CURRENT_KEY);
        else transaction.abort();
      };
      return () => true;
    });
    return outcome.ok;
  }

  /** Adds a row tagged with the held Recording; fails when none is held. */
  async function append(
    storeName: string,
    row: (recordingId: string) => EventsRow | AudioRow,
  ): Promise<boolean> {
    const outcome = await operate("readwrite", (transaction) => {
      const request = transaction.objectStore(RECORDING_STORE).get(CURRENT_KEY);
      request.onsuccess = () => {
        const current = request.result as RecordingRow | undefined;
        if (current) {
          transaction.objectStore(storeName).add(row(current.recordingId));
        } else transaction.abort();
      };
      return () => true;
    });
    return outcome.ok;
  }

  function onPageHide() {
    hidden = true;
    const unsaved = [...pendingEvents.values()].flat();
    if (unsaved.length > 0 && addToTail(unsaved)) {
      pendingEvents.forEach((_, token) => savedToTail.add(token));
    }
    pendingEvents.clear();
    if (pendingTrail) writeTrailTail(pendingTrail);
    pendingTrail = null;
    openTransactions.forEach((transaction) => {
      try {
        transaction.abort();
      } catch {
        // Already finished: nothing to abort.
      }
    });
  }

  // A page restored from the back/forward cache goes on writing: what its
  // hide put in `localStorage` is older than anything it writes now.
  function onPageShow() {
    hidden = false;
    const tail = readTail();
    const id = currentId;
    if (!id || tail?.recordingId !== id || tail.events.length === 0) return;
    writeTail(null);
    restoring = operateNow("readwrite", (transaction) => {
      const request = transaction.objectStore(RECORDING_STORE).get(CURRENT_KEY);
      request.onsuccess = () => {
        const current = request.result as RecordingRow | undefined;
        if (current?.recordingId !== id) return;
        const row: EventsRow = { recordingId: id, events: tail.events };
        transaction.objectStore(EVENTS_STORE).add(row);
      };
      return () => true;
    }).then((outcome) => {
      if (outcome.ok) return;
      // Kept for the next open, ahead of what a later hide adds.
      const later = readTail();
      const added = later?.recordingId === id ? later.events : [];
      writeTail({ recordingId: id, events: [...tail.events, ...added] });
    });
  }

  const opened = await operate("readwrite", (transaction) => {
    const request = transaction.objectStore(RECORDING_STORE).get(CURRENT_KEY);
    let id: string | null = null;
    request.onsuccess = () => {
      const row = request.result as RecordingRow | undefined;
      const expired =
        row !== undefined &&
        now() - row.startedAt >= NARRATED_STORE_LIFETIME_MS;
      if (!row || expired) {
        clearAll(transaction);
        return;
      }
      id = row.recordingId;
      const trail = trailTailOf(id);
      if (trail) {
        transaction
          .objectStore(RECORDING_STORE)
          .put({ ...row, trail }, CURRENT_KEY);
      }
      const tail = readTail();
      if (tail?.recordingId === id && tail.events.length > 0) {
        const tailRow: EventsRow = { recordingId: id, events: tail.events };
        transaction.objectStore(EVENTS_STORE).add(tailRow);
      }
    };
    return () => id;
  });
  if (!opened.ok) return null;
  // Whatever the tails held is in the store now, or belonged to no Recording.
  writeTail(null);
  writeTrailTail(null);
  currentId = opened.value;
  // A marker with no Recording behind it, or one past its 24 hours, goes.
  if (currentId === null) {
    markNarratedRecordingWaiting(localStorage, false);
    markTab(null);
  }

  page.addEventListener("pagehide", onPageHide);
  page.addEventListener("pageshow", onPageShow);

  return {
    async begin(start) {
      const row: RecordingRow = {
        ...start,
        state: "recording",
        stoppedAt: null,
        note: "",
        trail: null,
      };
      const outcome = await operate("readwrite", (transaction) => {
        clearAll(transaction);
        transaction.objectStore(RECORDING_STORE).put(row, CURRENT_KEY);
        return () => true;
      });
      if (!outcome.ok) return false;
      currentId = start.recordingId;
      writeTail(null);
      writeTrailTail(null);
      markNarratedRecordingWaiting(localStorage, true);
      markTab(start.recordingId);
      // Waits for a tab that still holds the Recording this one replaced.
      void liveness.claim(null);
      return true;
    },

    async appendEvents(events) {
      if (events.length === 0) return true;
      // The page is going away: only `localStorage` still takes a write.
      if (isHidden()) return addToTail(events);
      const token = {};
      pendingEvents.set(token, events);
      const written = await append(EVENTS_STORE, (recordingId) => ({
        recordingId,
        events,
      }));
      pendingEvents.delete(token);
      return written || savedToTail.has(token);
    },

    appendAudio(chunk) {
      // Copied: the caller may reuse its buffer, and a `Blob` would not
      // survive a Safari IndexedDB write.
      const bytes = chunk.bytes.slice().buffer;
      return append(AUDIO_STORE, (recordingId) => ({
        ...chunk,
        recordingId,
        bytes,
      }));
    },

    async writeTrail(trail) {
      // The page is going away: only `localStorage` still takes a write.
      if (isHidden()) return currentId !== null && writeTrailTail(trail);
      pendingTrail = trail;
      const written = await update((row) => ({ ...row, trail }));
      if (pendingTrail === trail) pendingTrail = null;
      // Newer than what an earlier hide saved, on a page restored from the
      // back/forward cache.
      if (written && currentId && trailTailOf(currentId)) {
        writeTrailTail(null);
      }
      return written;
    },

    writeNote(note) {
      return update((row) => ({ ...row, note }));
    },

    stop(stoppedAt, byItself = false) {
      return update((row) =>
        row.state === "recording"
          ? { ...row, state: "stopped", stoppedAt, stoppedByItself: byItself }
          : null,
      );
    },

    requestSend() {
      return update((row) =>
        row.state === "stopped" ? { ...row, state: "sendRequested" } : null,
      );
    },

    async read() {
      const outcome = await operate("readonly", (transaction) => {
        const rowRequest = transaction
          .objectStore(RECORDING_STORE)
          .get(CURRENT_KEY);
        const eventsRequest = transaction.objectStore(EVENTS_STORE).getAll();
        const audioRequest = transaction.objectStore(AUDIO_STORE).getAll();
        return () => {
          const row = rowRequest.result as RecordingRow | undefined;
          if (!row) return null;
          const eventRows = eventsRequest.result as EventsRow[];
          const audioRows = audioRequest.result as AudioRow[];
          const tail = readTail();
          const events = eventRows
            .filter((eventRow) => eventRow.recordingId === row.recordingId)
            .flatMap((eventRow) => eventRow.events);
          if (tail?.recordingId === row.recordingId) {
            events.push(...tail.events);
          }
          return {
            ...row,
            trail: trailTailOf(row.recordingId) ?? row.trail,
            events,
            audio: toSegments(
              audioRows.filter(
                (audioRow) => audioRow.recordingId === row.recordingId,
              ),
            ),
          };
        };
      });
      return outcome.ok
        ? { ok: true, recording: outcome.value }
        : { ok: false };
    },

    async erase() {
      const outcome = await operate("readwrite", (transaction) => {
        clearAll(transaction);
        return () => true;
      });
      currentId = null;
      // Erased even when the database failed, so nothing lingers there.
      const tailErased = writeTail(null);
      writeTrailTail(null);
      // Kept when the database failed, so the next load tries again.
      if (outcome.ok) {
        markNarratedRecordingWaiting(localStorage, false);
        markTab(null);
        liveness.release();
      }
      return outcome.ok && tailErased;
    },

    isRecordingTab() {
      return currentId !== null && readTab() === currentId;
    },

    claimLive: (waitMs) => liveness.claim(waitMs),

    releaseLive: () => liveness.release(),

    close() {
      page.removeEventListener("pagehide", onPageHide);
      page.removeEventListener("pageshow", onPageShow);
    },
  };
}

function readStorage(name: "localStorage" | "sessionStorage") {
  try {
    return window[name];
  } catch {
    return null;
  }
}

/** The store of the page this runs on. `null` when it cannot be opened. */
export async function openWindowNarratedStore() {
  try {
    return await openNarratedStore({
      indexedDB: window.indexedDB,
      localStorage: readStorage("localStorage"),
      sessionStorage: readStorage("sessionStorage"),
      now: Date.now,
      page: window,
      // Only in a secure context.
      locks: "locks" in navigator ? navigator.locks : null,
    });
  } catch {
    return null;
  }
}
