import { describe, expect, it, vi } from "vitest";

import type { TranscriptionConfig } from "@/server/transcription/config";
import { createOpenAiCompatibleTranscriber } from "@/server/transcription/openai-compatible";

const audio = new Uint8Array([1, 2, 3]);

function setUp(config: Partial<TranscriptionConfig> = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(
      Response.json({
        text: "Hello.",
        language: "english",
        segments: [{ text: "Hello.", start: 0, end: 1 }],
      }),
    ),
  );
  const transcriber = createOpenAiCompatibleTranscriber(
    {
      provider: "openai-compatible",
      apiKey: undefined,
      baseUrl: "http://localhost:8000",
      model: "Systran/faster-whisper-small",
      ...config,
    },
    { fetch, timeoutMs: 1000 },
  );
  return { fetch, transcriber };
}

function readRequest(fetch: ReturnType<typeof setUp>["fetch"]) {
  const [url, init] = fetch.mock.calls[0] ?? [];
  const form = init?.body;
  if (!(form instanceof FormData)) throw new Error("Expected a form.");
  return { url, init, form };
}

describe("createOpenAiCompatibleTranscriber", () => {
  it("posts the file to the configured base URL with the model and verbose_json, and no language", async () => {
    const { fetch, transcriber } = setUp();

    await transcriber.transcribe({
      audio,
      contentType: "audio/ogg",
      languageHint: "fr",
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const { url, init, form } = readRequest(fetch);
    expect(url).toBe("http://localhost:8000/v1/audio/transcriptions");
    expect(init?.method).toBe("POST");
    expect([...form.keys()].sort()).toEqual([
      "file",
      "model",
      "response_format",
    ]);
    expect(form.get("model")).toBe("Systran/faster-whisper-small");
    expect(form.get("response_format")).toBe("verbose_json");
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("Expected a file.");
    expect(file.name).toBe("recording.ogg");
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(audio);
  });

  it("sends no key when none is set", async () => {
    const { fetch, transcriber } = setUp();

    await transcriber.transcribe({
      audio,
      contentType: "audio/webm",
      languageHint: null,
    });

    expect(readRequest(fetch).init?.headers).toEqual({});
  });

  it("sends the key as a bearer token when set, and drops a trailing slash from the base URL", async () => {
    const { fetch, transcriber } = setUp({
      apiKey: "secret",
      baseUrl: "https://whisper.example.com/",
    });

    await transcriber.transcribe({
      audio,
      contentType: "audio/webm",
      languageHint: null,
    });

    const { url, init } = readRequest(fetch);
    expect(url).toBe("https://whisper.example.com/v1/audio/transcriptions");
    expect(init?.headers).toEqual({ Authorization: "Bearer secret" });
  });

  it("returns the language the server detected", async () => {
    const { transcriber } = setUp();

    const result = await transcriber.transcribe({
      audio,
      contentType: "audio/webm",
      languageHint: null,
    });

    expect(result).toEqual({
      ok: true,
      sentences: [{ text: "Hello.", startMs: 0, endMs: 1000 }],
      language: "english",
    });
  });
});
