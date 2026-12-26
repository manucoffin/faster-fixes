import { vi } from "vitest";

/** Stubs a window whose history API moves `location.href`, as a router drives it. */
export function fakeWindow(href: string) {
  const location = { href };
  const history = {
    state: { router: "home" } as unknown,
    replaceState(state: unknown, _unused: string, url: string) {
      history.state = state;
      location.href = url;
    },
  };
  vi.stubGlobal("window", {
    location,
    history,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  });
  return { location, history };
}
