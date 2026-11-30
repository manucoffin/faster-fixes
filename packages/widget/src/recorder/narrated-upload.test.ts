import type { FeedbackClient } from "@fasterfixes/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { NarratedTake } from "./contract.js";
import {
  NARRATED_RECORDING_FORMAT_VERSION,
  readLanguageHint,
  sendNarratedRecording,
  toNarratedUpload,
} from "./narrated-upload.js";

const take: NarratedTake = {
  recordingId: "5b0c4a9e-3a51-4a1e-8f4f-0a2f1d3c9b77",
  pageUrl: "https://example.com/checkout",
  events: new Blob(["gzipped"], { type: "application/gzip" }),
  startedAt: 1_700_000_000_000,
  durationMs: 42_000,
  audio: [
    {
      bytes: new Uint8Array([1, 2, 3]),
      contentType: "audio/webm;codecs=opus",
      startedAt: 1_700_000_000_000,
      durationMs: 42_000,
    },
  ],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readLanguageHint", () => {
  it("keeps the browser's languages and the document's lang", () => {
    expect(
      readLanguageHint({ languages: ["fr-FR", "en"], documentLang: " fr " }),
    ).toEqual({ languages: ["fr-FR", "en"], documentLang: "fr" });
  });

  it("leaves out an empty lang and stays within the server's limits", () => {
    const hint = readLanguageHint({
      languages: [...Array.from({ length: 25 }, () => "en"), "x".repeat(40)],
      documentLang: "",
    });
    expect(hint).toEqual({ languages: Array.from({ length: 20 }, () => "en") });
  });
});

describe("toNarratedUpload", () => {
  it("carries the identifier, the page where it started, the events and one audio part per segment", async () => {
    const upload = toNarratedUpload(
      take,
      { comment: "", viewportWidth: 1280 },
      { languages: ["en"] },
    );

    expect(upload.recordingId).toBe(take.recordingId);
    expect(upload.events).toBe(take.events);
    expect(upload.data).toEqual({
      comment: "",
      viewportWidth: 1280,
      pageUrl: "https://example.com/checkout",
      durationMs: 42_000,
      formatVersion: NARRATED_RECORDING_FORMAT_VERSION,
      languageHint: { languages: ["en"] },
      audioSegments: [
        {
          contentType: "audio/webm;codecs=opus",
          startedAt: 1_700_000_000_000,
          durationMs: 42_000,
        },
      ],
    });
    expect(upload.audio).toHaveLength(1);
    expect(upload.audio[0]?.type).toBe("audio/webm;codecs=opus");
    expect([...new Uint8Array(await upload.audio[0]!.arrayBuffer())]).toEqual([
      1, 2, 3,
    ]);
  });
});

describe("sendNarratedRecording", () => {
  function stubPage() {
    vi.stubGlobal("navigator", { languages: ["de-DE"] });
    vi.stubGlobal("document", { documentElement: { lang: "de" } });
  }

  it("sends through the client with the language hint and passes its answer on", async () => {
    stubPage();
    const send = vi.fn<NonNullable<FeedbackClient["sendNarratedRecording"]>>(
      () => Promise.resolve({ outcome: "plan-refused" }),
    );
    const client = { sendNarratedRecording: send } as unknown as FeedbackClient;

    const result = await sendNarratedRecording(
      take,
      { comment: "" },
      { client, reviewerToken: "token" },
    );

    expect(result).toEqual({ outcome: "plan-refused" });
    expect(send).toHaveBeenCalledTimes(1);
    const [upload, token] = send.mock.calls[0]!;
    expect(token).toBe("token");
    expect(upload.data.languageHint).toEqual({
      languages: ["de-DE"],
      documentLang: "de",
    });
  });

  it("answers failed, without throwing, when the client cannot send or rejects", async () => {
    stubPage();
    const options = { reviewerToken: "token" };

    await expect(
      sendNarratedRecording(
        take,
        {},
        {
          ...options,
          client: {} as FeedbackClient,
        },
      ),
    ).resolves.toEqual({ outcome: "failed", status: 0 });
    await expect(
      sendNarratedRecording(
        take,
        {},
        {
          ...options,
          client: {
            sendNarratedRecording: () => Promise.reject(new Error("boom")),
          } as unknown as FeedbackClient,
        },
      ),
    ).resolves.toEqual({ outcome: "failed", status: 0 });
  });
});
