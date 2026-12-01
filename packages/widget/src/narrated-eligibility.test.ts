import type { FeedbackClient, WidgetConfig } from "@fasterfixes/core";
import { describe, expect, it } from "vitest";

import {
  readNarratedRecordingOffer,
  resolveNarratedRecordingOffer,
  takesPartInNarratedRecording,
} from "./narrated-eligibility.js";
import type { BrowserCapabilities } from "./narrated-eligibility.js";

const desktop: BrowserCapabilities = {
  isSecureContext: true,
  hasMediaRecorder: true,
  hasCompressionStream: true,
  hasIndexedDb: true,
  userAgent:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  maxTouchPoints: 0,
};

const offeredConfig: WidgetConfig = {
  enabled: true,
  branding: true,
  narratedRecordingOffered: true,
  narratedRecordingMaxDurationSeconds: 300,
};

const noop = () => Promise.reject(new Error("not called"));

// Only the presence of `sendNarratedRecording` matters to the offer.
const client = {
  sendNarratedRecording: noop,
} as unknown as FeedbackClient;
const clientWithoutNarrated = {} as FeedbackClient;

function offer(
  overrides: {
    enabled?: boolean;
    config?: WidgetConfig;
    client?: FeedbackClient;
    browser?: Partial<BrowserCapabilities>;
  } = {},
) {
  return resolveNarratedRecordingOffer({
    enabled: overrides.enabled ?? true,
    config: overrides.config ?? offeredConfig,
    client: overrides.client ?? client,
    browser: { ...desktop, ...overrides.browser },
  });
}

describe("resolveNarratedRecordingOffer", () => {
  it("offers it with the maximum from the config when every condition holds", () => {
    expect(offer()).toEqual({ maxDurationSeconds: 300 });
  });

  it("follows a shorter maximum from the config", () => {
    expect(
      offer({
        config: { ...offeredConfig, narratedRecordingMaxDurationSeconds: 20 },
      }),
    ).toEqual({ maxDurationSeconds: 20 });
  });

  it("withholds it when the option is off", () => {
    expect(offer({ enabled: false })).toBeNull();
  });

  it("withholds it when the config has no narrated fields", () => {
    expect(offer({ config: { enabled: true, branding: true } })).toBeNull();
  });

  it("withholds it when the config says not offered", () => {
    expect(
      offer({ config: { ...offeredConfig, narratedRecordingOffered: false } }),
    ).toBeNull();
  });

  it("withholds it when the config gives no maximum", () => {
    expect(
      offer({
        config: {
          enabled: true,
          branding: true,
          narratedRecordingOffered: true,
        },
      }),
    ).toBeNull();
  });

  it("withholds it from a client that cannot send one", () => {
    expect(offer({ client: clientWithoutNarrated })).toBeNull();
  });

  it.each([
    ["an insecure context", { isSecureContext: false }],
    ["a browser without MediaRecorder", { hasMediaRecorder: false }],
    ["a browser without CompressionStream", { hasCompressionStream: false }],
    ["a browser without IndexedDB", { hasIndexedDb: false }],
    [
      "a phone",
      {
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
        maxTouchPoints: 5,
      },
    ],
  ])("withholds it on %s", (_, browser) => {
    expect(offer({ browser })).toBeNull();
  });
});

describe("readNarratedRecordingOffer", () => {
  it("reads the offer and its maximum from the config alone", () => {
    expect(readNarratedRecordingOffer(offeredConfig)).toEqual({
      maxDurationSeconds: 300,
    });
    expect(
      readNarratedRecordingOffer({
        ...offeredConfig,
        narratedRecordingMaxDurationSeconds: 120,
      }),
    ).toEqual({ maxDurationSeconds: 120 });
  });

  it("is null for a config that no longer offers it, or never knew it", () => {
    expect(
      readNarratedRecordingOffer({
        ...offeredConfig,
        narratedRecordingOffered: false,
      }),
    ).toBeNull();
    expect(
      readNarratedRecordingOffer({ enabled: true, branding: true }),
    ).toBeNull();
    expect(
      readNarratedRecordingOffer({
        ...offeredConfig,
        narratedRecordingMaxDurationSeconds: 0,
      }),
    ).toBeNull();
  });
});

describe("takesPartInNarratedRecording", () => {
  function takesPart(
    overrides: {
      enabled?: boolean;
      client?: FeedbackClient;
      browser?: Partial<BrowserCapabilities>;
    } = {},
  ) {
    return takesPartInNarratedRecording({
      enabled: overrides.enabled ?? true,
      client: overrides.client ?? client,
      browser: { ...desktop, ...overrides.browser },
    });
  }

  it("takes part with the option on, a client that can send and a browser that can record", () => {
    expect(takesPart()).toBe(true);
  });

  it("does not depend on the server offering a new Recording", () => {
    const notOffered = {
      ...offeredConfig,
      narratedRecordingOffered: false,
    };
    expect(
      resolveNarratedRecordingOffer({
        enabled: true,
        config: notOffered,
        client,
        browser: desktop,
      }),
    ).toBeNull();
    expect(takesPart()).toBe(true);
  });

  it("does not take part with the option off", () => {
    expect(takesPart({ enabled: false })).toBe(false);
  });

  it("does not take part with a client that cannot send one", () => {
    expect(takesPart({ client: clientWithoutNarrated })).toBe(false);
  });

  it("does not take part where the browser cannot record", () => {
    expect(takesPart({ browser: { hasIndexedDb: false } })).toBe(false);
  });
});
