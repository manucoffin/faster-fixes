import { describe, expect, it, vi } from "vitest";

import {
  MISTRAL_DEFAULT_MODEL,
  MISTRAL_EU_BASE_URL,
  type TranscriptionConfig,
} from "@/server/transcription/config";
import {
  createTranscriber,
  TRANSCRIPTION_TIMEOUT_MS,
  type TranscriptionResult,
} from "@/server/transcription/transcriber";

const configs: TranscriptionConfig[] = [
  {
    provider: "mistral",
    apiKey: "secret",
    baseUrl: MISTRAL_EU_BASE_URL,
    model: MISTRAL_DEFAULT_MODEL,
  },
  {
    provider: "openai-compatible",
    apiKey: undefined,
    baseUrl: "http://localhost:8000",
    model: "whisper",
  },
];

const request = {
  audio: new Uint8Array([1, 2, 3]),
  contentType: "audio/webm",
  languageHint: null,
};

describe("createTranscriber", () => {
  it.each([
    ["mistral", "https://api.eu.mistral.ai/v1/audio/transcriptions"],
    ["openai-compatible", "http://localhost:8000/v1/audio/transcriptions"],
  ])("gives the %s adapter for its configuration", async (provider, url) => {
    const config = configs.find((entry) => entry.provider === provider);
    if (!config) throw new Error("Unknown provider.");
    const fetch = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(Response.json({ text: "", segments: [] })),
    );

    await createTranscriber(config, { fetch }).transcribe(request);

    expect(fetch.mock.calls[0]?.[0]).toBe(url);
  });

  it("keeps each attempt below the background route's 60 s run time", () => {
    expect(TRANSCRIPTION_TIMEOUT_MS).toBeLessThan(50_000);
  });
});

describe.each(configs)("the $provider adapter", (config) => {
  function transcribeWith(
    answer: typeof globalThis.fetch,
    timeoutMs = 1000,
  ): Promise<TranscriptionResult> {
    const fetch = vi.fn<typeof globalThis.fetch>(answer);
    return createTranscriber(config, { fetch, timeoutMs }).transcribe(request);
  }

  function answerWith(body: unknown, status = 200) {
    return () => Promise.resolve(Response.json(body, { status }));
  }

  it("turns each segment into one trimmed sentence, in time order, on the file's clock", async () => {
    const result = await transcribeWith(
      answerWith({
        text: "Hello there. The button is broken. ",
        language: "en",
        segments: [
          { text: " The button is broken. ", start: 2.5, end: 4.2504 },
          { text: "   ", start: 1.6, end: 2 },
          { text: "Hello there.", start: 0.04, end: 1.5 },
        ],
      }),
    );

    expect(result).toEqual({
      ok: true,
      language: "en",
      sentences: [
        { text: "Hello there.", startMs: 40, endMs: 1500 },
        { text: "The button is broken.", startMs: 2500, endMs: 4250 },
      ],
    });
  });

  it("never splits or merges a segment", async () => {
    const result = await transcribeWith(
      answerWith({
        text: "One. Two. Three",
        segments: [
          { text: "One. Two.", start: 0, end: 2 },
          { text: "Three", start: 2, end: 3 },
        ],
      }),
    );

    expect(result.ok && result.sentences.map((s) => s.text)).toEqual([
      "One. Two.",
      "Three",
    ]);
  });

  it.each([
    ["no segment", { text: "", segments: [] }],
    [
      "only blank segments",
      { text: " ", segments: [{ text: " ", start: 0, end: 1 }] },
    ],
    ["no segment field", { text: "" }],
  ])(
    "returns no sentence, not a failure, on an answer with %s",
    async (_, body) => {
      expect(await transcribeWith(answerWith(body))).toEqual({
        ok: true,
        sentences: [],
        language: null,
      });
    },
  );

  it.each([
    ["an empty segment list", { text: "Hello.", segments: [] }],
    ["no segment field", { text: "Hello." }],
  ])(
    "fails for good on text with %s, and the reason carries no sentence",
    async (_, body) => {
      const result = await transcribeWith(answerWith(body));

      expect(result).toEqual({
        ok: false,
        retriable: false,
        reason: "text with no timestamped segments",
      });
    },
  );

  it.each([
    ["not JSON", () => Promise.resolve(new Response("<html>"))],
    [
      "segments without timestamps",
      answerWith({ text: "Hi.", segments: [{ text: "Hi." }] }),
    ],
    ["a JSON array", answerWith([1, 2])],
  ])("fails for good on an answer that is %s", async (_, answer) => {
    expect(await transcribeWith(answer)).toEqual({
      ok: false,
      retriable: false,
      reason: "unreadable answer",
    });
  });

  it.each([
    [400, { message: "Invalid model" }, "HTTP 400"],
    [401, { type: "invalid_api_key" }, "HTTP 401 (invalid_api_key)"],
    [
      402,
      { object: "error", type: "billing_no_api_budget_configured" },
      "HTTP 402 (billing_no_api_budget_configured)",
    ],
    [
      404,
      { error: { type: "invalid_request_error", code: "model_not_found" } },
      "HTTP 404 (model_not_found)",
    ],
    [422, { type: "a sentence with spaces" }, "HTTP 422"],
  ])("fails for good on a %i client error", async (status, body, reason) => {
    expect(await transcribeWith(answerWith(body, status))).toEqual({
      ok: false,
      retriable: false,
      reason,
    });
  });

  it.each([408, 429, 500, 502, 503])(
    "fails with another attempt worth it on a %i",
    async (status) => {
      const result = await transcribeWith(() =>
        Promise.resolve(new Response("busy", { status })),
      );

      expect(result).toEqual({
        ok: false,
        retriable: true,
        reason: `HTTP ${status}`,
      });
    },
  );

  it("fails with another attempt worth it on a network error", async () => {
    const result = await transcribeWith(() =>
      Promise.reject(new TypeError("fetch failed")),
    );

    expect(result).toEqual({
      ok: false,
      retriable: true,
      reason: "network error",
    });
  });

  it("fails with another attempt worth it when the attempt times out", async () => {
    const result = await transcribeWith((...[, init]) => {
      const signal = init?.signal;
      return new Promise<Response>((_, reject) => {
        signal?.addEventListener("abort", () => {
          reject(signal.reason);
        });
      });
    }, 5);

    expect(result).toEqual({
      ok: false,
      retriable: true,
      reason: "timed out after 5 ms",
    });
  });
});
