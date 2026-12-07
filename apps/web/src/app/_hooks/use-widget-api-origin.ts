import { isCloud } from "@/utils/environment/env";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * The `apiOrigin` a widget snippet must carry: this instance's own origin when
 * self-hosted, none on the cloud, where the widget's default already points.
 * The server render has no origin, so the snippet gains it after hydration.
 */
export function useWidgetApiOrigin(): string | undefined {
  return useSyncExternalStore(
    subscribe,
    () => (isCloud() ? undefined : window.location.origin),
    () => undefined,
  );
}
