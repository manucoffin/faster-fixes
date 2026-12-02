import type { FeedbackClient } from "@fasterfixes/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { NarratedTake } from "./contract.js";
import {
  NARRATED_RECORDING_FORMAT_VERSION,
  readLanguageHint,
  sendNarratedRecording,
  toNarratedUpload,
} from "./narrated-upload.js";

const kept = {
  writeNote: vi.fn(() => Promise.resolve(true)),
  requestSend: vi.fn(() => Promise.resolve(true)),
  erase: vi.fn(() => Promise.resolve()),
};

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
  trail: () => null,
  kept,
};

beforeEach(() => {
  vi.clearAllMocks();
});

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
    expect(upload.data).not.toHaveProperty("diagnosticTrail");
    expect(upload.audio[0]?.type).toBe("audio/webm;codecs=opus");
    expect([...new Uint8Array(await upload.audio[0]!.arrayBuffer())]).toEqual([
      1, 2, 3,
    ]);
  });
});

describe("toNarratedUpload with a Trail", () => {
  it("carries the Trail as it stands when the request is built", () => {
    const trail = {
      console: [{ level: "error" as const, message: "boom", timestamp: 1 }],
      network: [],
      leftOut: { console: 2, network: 0 },
    };
    let current = { ...trail, console: [] as typeof trail.console };
    const upload = () =>
      toNarratedUpload(
        { ...take, trail: () => current },
        { comment: "" },
        { languages: [] },
      );

    expect(upload().data.diagnosticTrail?.console).toEqual([]);
    current = trail;
    expect(upload().data.diagnosticTrail).toEqual(trail);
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

  it("marks the send requested, then erases the take from the origin once sent", async () => {
    stubPage();
    const order: string[] = [];
    kept.requestSend.mockImplementationOnce(() => {
      order.push("requestSend");
      return Promise.resolve(true);
    });
    const client = {
      sendNarratedRecording: () => {
        order.push("send");
        return Promise.resolve({ outcome: "sent", feedback: {} });
      },
    } as unknown as FeedbackClient;

    await sendNarratedRecording(
      take,
      { comment: "" },
      { client, reviewerToken: "token" },
    );

    expect(order).toEqual(["requestSend", "send"]);
    expect(kept.erase).toHaveBeenCalledTimes(1);
  });

  it("keeps the take on the origin when the send fails or is refused", async () => {
    stubPage();
    for (const answer of [
      Promise.resolve({ outcome: "failed", status: 500 }),
      Promise.resolve({ outcome: "plan-refused" }),
      Promise.reject(new Error("offline")),
    ]) {
      answer.catch(() => undefined);
      await sendNarratedRecording(
        take,
        { comment: "" },
        {
          client: {
            sendNarratedRecording: () => answer,
          } as unknown as FeedbackClient,
          reviewerToken: "token",
        },
      );
    }

    expect(kept.erase).not.toHaveBeenCalled();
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
