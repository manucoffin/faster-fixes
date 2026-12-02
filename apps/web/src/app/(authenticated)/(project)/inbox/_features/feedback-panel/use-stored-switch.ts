import { useCallback, useSyncExternalStore } from "react";

// Every switch of this tab, so a change shows in each reader at once; the
// `storage` event only reaches the other tabs.
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * A switch remembered in this browser from one opening to the next. Nothing
 * is stored on the server. Storage that cannot be read or written, as in a
 * private window, leaves the default.
 */
export function useStoredSwitch(
  key: string,
  defaultValue: boolean,
): [boolean, (next: boolean) => void] {
  const read = () => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? defaultValue : stored === "true";
    } catch {
      return defaultValue;
    }
  };
  const value = useSyncExternalStore(subscribe, read, () => defaultValue);

  const set = useCallback(
    (next: boolean) => {
      try {
        window.localStorage.setItem(key, String(next));
      } catch {
        return;
      }
      listeners.forEach((listener) => listener());
    },
    [key],
  );

  return [value, set];
}
