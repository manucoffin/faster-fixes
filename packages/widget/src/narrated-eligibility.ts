import type { FeedbackClient, WidgetConfig } from "@fasterfixes/core";

import { isExcludedDevice } from "./narrated-device.js";

/** What the Widget knows of the browser when it decides to offer the control. */
export type BrowserCapabilities = {
  isSecureContext: boolean;
  hasMediaRecorder: boolean;
  hasCompressionStream: boolean;
  hasIndexedDb: boolean;
  userAgent: string;
  maxTouchPoints: number;
};

/** The narrated Recording as offered on this page. */
export type NarratedRecordingOffer = {
  maxDurationSeconds: number;
};

type OfferInput = {
  /** The `narratedRecording` option. */
  enabled: boolean;
  config: WidgetConfig;
  client: FeedbackClient;
  browser: BrowserCapabilities;
};

export function readBrowserCapabilities(window: Window): BrowserCapabilities {
  return {
    isSecureContext: window.isSecureContext,
    hasMediaRecorder: "MediaRecorder" in window,
    hasCompressionStream: "CompressionStream" in window,
    hasIndexedDb: "indexedDB" in window,
    userAgent: window.navigator.userAgent,
    maxTouchPoints: window.navigator.maxTouchPoints,
  };
}

function canRecord(browser: BrowserCapabilities) {
  return (
    browser.isSecureContext &&
    browser.hasMediaRecorder &&
    browser.hasCompressionStream &&
    browser.hasIndexedDb &&
    !isExcludedDevice(browser.userAgent, browser.maxTouchPoints)
  );
}

/**
 * Whether the microphone control is shown, and with which maximum. `null`
 * means absent, with no message: the option is off, the server does not offer
 * it (a server older than the feature sends no field), the browser cannot
 * record, the device is a phone or a tablet, or the client cannot send one.
 */
export function resolveNarratedRecordingOffer({
  enabled,
  config,
  client,
  browser,
}: OfferInput): NarratedRecordingOffer | null {
  const maxDurationSeconds = config.narratedRecordingMaxDurationSeconds;
  if (
    !enabled ||
    config.narratedRecordingOffered !== true ||
    typeof maxDurationSeconds !== "number" ||
    maxDurationSeconds <= 0 ||
    typeof client.sendNarratedRecording !== "function" ||
    !canRecord(browser)
  ) {
    return null;
  }
  return { maxDurationSeconds };
}
