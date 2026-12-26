import type { Page } from "@playwright/test";

type StoredRecording = {
  state: string;
  recordingId: string;
  pageUrl: string;
  note: string | null;
  maxDurationSeconds: number;
  events: number;
  audioBytes: number;
} | null;

// What the origin's local store holds. Never creates the database: a test
// that opened it first would leave the Widget's upgrade undone.
export function readNarratedStore(page: Page) {
  return page.evaluate(async (): Promise<StoredRecording> => {
    const name = "fasterfixes-narrated-recording";
    const databases = await indexedDB.databases();
    if (!databases.some((database) => database.name === name)) return null;
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = database.transaction(
      ["recording", "events", "audio"],
      "readonly",
    );
    const read = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const [row, eventRows, audioRows] = await Promise.all([
      read(transaction.objectStore("recording").get("current")),
      read(transaction.objectStore("events").getAll()),
      read(transaction.objectStore("audio").getAll()),
    ]);
    database.close();
    if (!row) return null;
    return {
      state: row.state,
      recordingId: row.recordingId,
      pageUrl: row.pageUrl,
      note: row.note ?? null,
      maxDurationSeconds: row.maxDurationSeconds,
      events: eventRows.reduce(
        (sum: number, eventRow: { events: unknown[] }) =>
          sum + eventRow.events.length,
        0,
      ),
      audioBytes: audioRows.reduce(
        (sum: number, audioRow: { bytes: ArrayBuffer }) =>
          sum + audioRow.bytes.byteLength,
        0,
      ),
    };
  });
}

export async function holdsNarratedRecording(page: Page) {
  return (await readNarratedStore(page)) !== null;
}

// The note the origin's store holds with the take.
export async function readNarratedStoreNote(page: Page) {
  return (await readNarratedStore(page))?.note ?? null;
}
