import type { Page } from "@playwright/test";

// The note the origin's store holds with the take.
export function readNarratedStoreNote(page: Page) {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("fasterfixes-narrated-recording");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const row = await new Promise<{ note?: string } | undefined>(
      (resolve, reject) => {
        const request = database
          .transaction("recording", "readonly")
          .objectStore("recording")
          .get("current");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      },
    );
    database.close();
    return row?.note ?? null;
  });
}
