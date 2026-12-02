"use client";

import { cn } from "@workspace/ui/lib/utils";
import { X } from "lucide-react";
import Link from "next/link";
import * as React from "react";

// Bump this key to re-show the banner after a future launch/campaign.
const DISMISS_STORAGE_KEY = "launch-banner-narrated-recording-dismissed";

// Announcement window: 2 Dec 2026 through 2 Jan 2027, 09:00 Paris (CET,
// UTC+1). Stored as fixed UTC instants so the window is identical regardless
// of viewer timezone.
const WINDOW_START_MS = Date.UTC(2026, 11, 2, 8, 0, 0);
const WINDOW_END_MS = Date.UTC(2027, 0, 2, 8, 0, 0);

// Read once per render on the client; nothing notifies a change, and a
// dismissal in this tab is tracked in state instead.
function subscribeToNothing() {
  return () => {};
}

function getIsEligible() {
  const now = Date.now();
  const inWindow = now >= WINDOW_START_MS && now < WINDOW_END_MS;
  const dismissed = localStorage.getItem(DISMISS_STORAGE_KEY) === "true";
  return inWindow && !dismissed;
}

// SSR and hydration render nothing; the banner appears only once the client
// confirms we're inside the announcement window and localStorage holds no prior
// dismissal. Avoids a flash for users who already closed it or are off-window.
function getServerIsEligible() {
  return false;
}

export function LaunchBanner() {
  const isEligible = React.useSyncExternalStore(
    subscribeToNothing,
    getIsEligible,
    getServerIsEligible,
  );
  const [isDismissed, setIsDismissed] = React.useState(false);

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_STORAGE_KEY, "true");
    setIsDismissed(true);
  };

  if (!isEligible || isDismissed) {
    return null;
  }

  return (
    <div className="relative bg-primary text-primary-foreground">
      <div className="mx-auto flex items-center justify-center gap-2 px-10 py-4 text-center">
        <p>
          <span aria-hidden="true">🎙️</span> New: screen recording with voice.
          Clients show the bug and talk you through it.{" "}
          <Link
            href="/docs/widget/narrated-recording"
            className="font-medium underline underline-offset-2"
          >
            Read the docs
          </Link>
        </p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss banner"
        className={cn(
          "absolute top-1/2 right-2 -translate-y-1/2 rounded-sm p-1",
          "opacity-80 transition-opacity hover:opacity-100",
          "outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/50",
        )}
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
