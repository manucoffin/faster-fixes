// Tells the Widget at mount that the origin holds a narrated Recording,
// without fetching the recorder file that owns the store: ordinary visitors
// never download it for this. The store sets and clears it; the Widget only
// reads it.
const NARRATED_WAITING_KEY = "fasterfixes-narrated-recording-waiting";

function readLocalStorage(window: Window) {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Whether a narrated Recording may wait on this origin. Never throws. */
export function isNarratedRecordingWaiting(window: Window) {
  try {
    const storage = readLocalStorage(window);
    return storage !== null && storage.getItem(NARRATED_WAITING_KEY) !== null;
  } catch {
    return false;
  }
}

/** Never throws: a storage that refuses the write leaves the marker as it was. */
export function markNarratedRecordingWaiting(
  storage: Storage | null,
  waiting: boolean,
) {
  try {
    if (waiting) storage?.setItem(NARRATED_WAITING_KEY, "1");
    else storage?.removeItem(NARRATED_WAITING_KEY);
  } catch {
    // Full or blocked storage: the next load decides with what it finds.
  }
}
