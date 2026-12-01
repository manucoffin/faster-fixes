// Which page holds the origin's narrated Recording right now: the one
// recording it, offering it or uploading it. A Web Lock, which the browser
// releases when the page goes away, a crashed or killed one included, so
// liveness never relies on a clean unload.
const LOCK_NAME = "fasterfixes-narrated-recording";

export type NarratedLiveness = {
  /**
   * Holds the Recording for this page until `release`. Resolves to `true`
   * when this page holds it, `false` when another page does, and `null` when
   * the browser cannot tell. `waitMs` is how long to wait for another page to
   * let go: `0` asks once, `null` waits as long as it takes. Never rejects.
   */
  claim: (waitMs: number | null) => Promise<boolean | null>;
  release: () => void;
};

const UNKNOWN: NarratedLiveness = {
  claim: () => Promise.resolve(null),
  release() {},
};

// One per page: every store a page opens shares its hold.
const byManager = new WeakMap<LockManager, NarratedLiveness>();

/**
 * The page's hold on the Recording. Let go at `pagehide`, so a page the
 * browser keeps in its back/forward cache never blocks the next page of its
 * own tab, and taken again at `pageshow` when it was held.
 */
export function narratedLiveness(
  locks: LockManager | null,
  page: EventTarget,
): NarratedLiveness {
  if (!locks) return UNKNOWN;
  const manager = locks;
  const existing = byManager.get(manager);
  if (existing) return existing;

  let claiming: Promise<boolean | null> | null = null;
  let letGo: (() => void) | null = null;
  // Bumped at each release, so a claim still queued then lets go at once.
  let generation = 0;
  let heldAtHide = false;

  function claim(waitMs: number | null) {
    if (claiming) return claiming;
    const current = generation;
    const attempt = new Promise<boolean | null>((resolve) => {
      const controller = new AbortController();
      const timer =
        waitMs !== null && waitMs > 0
          ? setTimeout(() => controller.abort(), waitMs)
          : undefined;
      const options: LockOptions =
        waitMs === 0 ? { ifAvailable: true } : { signal: controller.signal };
      try {
        manager
          .request(LOCK_NAME, options, (lock) => {
            clearTimeout(timer);
            // Not granted, or released while queued: nothing is held.
            if (!lock || current !== generation) {
              resolve(false);
              return undefined;
            }
            resolve(true);
            return new Promise<void>((done) => {
              letGo = done;
            });
          })
          // Aborted at the end of the wait: another page holds it.
          .catch(() => {
            clearTimeout(timer);
            resolve(false);
          });
      } catch {
        clearTimeout(timer);
        resolve(null);
      }
    });
    const settled = attempt.then((held) => {
      // Only a hold is remembered: the next claim asks again.
      if (held !== true && claiming === settled) claiming = null;
      return held;
    });
    claiming = settled;
    return settled;
  }

  function release() {
    generation += 1;
    claiming = null;
    letGo?.();
    letGo = null;
  }

  page.addEventListener("pagehide", () => {
    heldAtHide = letGo !== null;
    release();
  });
  page.addEventListener("pageshow", () => {
    if (heldAtHide) void claim(0);
    heldAtHide = false;
  });

  const liveness = { claim, release };
  byManager.set(manager, liveness);
  return liveness;
}
