import { describe, expect, it, vi } from "vitest";

import {
  MISTRAL_DEFAULT_MODEL,
  MISTRAL_EU_BASE_URL,
} from "@/server/transcription/config";
import { createMistralTranscriber } from "@/server/transcription/mistral";

const audio = new Uint8Array([1, 2, 3]);

function setUp(baseUrl = MISTRAL_EU_BASE_URL, model = MISTRAL_DEFAULT_MODEL) {
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(
      Response.json({
        text: "Hello.",
        language: null,
        segments: [{ text: "Hello.", start: 0, end: 1 }],
      }),
    ),
  );
  const transcriber = createMistralTranscriber(
    { provider: "mistral", apiKey: "secret", baseUrl, model },
    { fetch, timeoutMs: 1000 },
  );
  return { fetch, transcriber };
}

function readRequest(fetch: ReturnType<typeof setUp>["fetch"]) {
  const [url, init] = fetch.mock.calls[0] ?? [];
  const form = init?.body;
  if (!(form instanceof FormData)) throw new Error("Expected a form.");
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("Expected a file.");
  return { url, init, form, file };
}

describe("createMistralTranscriber", () => {
  it("posts the file to the EU endpoint with the key, the model and segment timestamps, and no language", async () => {
    const { fetch, transcriber } = setUp();

    await transcriber.transcribe({
      audio,
      contentType: "audio/webm;codecs=opus",
      languageHint: "fr",
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const { url, init, form, file } = readRequest(fetch);
    expect(url).toBe("https://api.eu.mistral.ai/v1/audio/transcriptions");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ Authorization: "Bearer secret" });
    expect([...form.keys()].sort()).toEqual([
      "file",
      "model",
      "timestamp_granularities",
    ]);
    expect(form.get("model")).toBe("voxtral-mini-transcribe-3-0");
    expect(form.get("timestamp_granularities")).toBe("segment");
    expect(file.name).toBe("recording.webm");
    expect(file.type).toBe("audio/webm;codecs=opus");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(audio);
  });

  it("names an AAC file .m4a and drops a trailing slash from the base URL", async () => {
    const { fetch, transcriber } = setUp(
      `${MISTRAL_EU_BASE_URL}/`,
      "voxtral-mini-transcribe-3",
    );

    await transcriber.transcribe({
      audio,
      contentType: "audio/mp4",
      languageHint: null,
    });

    const { url, form, file } = readRequest(fetch);
    expect(url).toBe("https://api.eu.mistral.ai/v1/audio/transcriptions");
    expect(form.get("model")).toBe("voxtral-mini-transcribe-3");
    expect(file.name).toBe("recording.m4a");
  });

  it("reads Mistral's answer, whose language is null", async () => {
    const { transcriber } = setUp();

    const result = await transcriber.transcribe({
      audio,
      contentType: "audio/webm",
      languageHint: null,
    });

    expect(result).toEqual({
      ok: true,
      sentences: [{ text: "Hello.", startMs: 0, endMs: 1000 }],
      language: null,
    });
  });
});
