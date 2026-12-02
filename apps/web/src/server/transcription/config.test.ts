import { afterEach, describe, expect, it, vi } from "vitest";

import {
  isTranscriptionEnabled,
  MISTRAL_DEFAULT_MODEL,
  MISTRAL_EU_BASE_URL,
  parseTranscriptionConfig,
  TranscriptionConfigurationError,
  type TranscriptionEnv,
} from "@/server/transcription/config";

describe("parseTranscriptionConfig", () => {
  it.each<[string, TranscriptionEnv]>([
    ["nothing is set", {}],
    ["the provider is blank", { TRANSCRIPTION_PROVIDER: " " }],
    [
      "the other three variables are set with no provider",
      {
        TRANSCRIPTION_API_KEY: "key",
        TRANSCRIPTION_BASE_URL: "http://localhost:8000",
        TRANSCRIPTION_MODEL: "whisper",
      },
    ],
  ])("turns transcription off when %s", (_, env) => {
    expect(parseTranscriptionConfig(env)).toBeNull();
  });

  it.each<
    [string, TranscriptionEnv, ReturnType<typeof parseTranscriptionConfig>]
  >([
    [
      "mistral with only its key, on the EU host and the default model",
      { TRANSCRIPTION_PROVIDER: "mistral", TRANSCRIPTION_API_KEY: "key" },
      {
        provider: "mistral",
        apiKey: "key",
        baseUrl: MISTRAL_EU_BASE_URL,
        model: MISTRAL_DEFAULT_MODEL,
      },
    ],
    [
      "mistral with every variable",
      {
        TRANSCRIPTION_PROVIDER: "mistral",
        TRANSCRIPTION_API_KEY: "key",
        TRANSCRIPTION_BASE_URL: "https://mistral.example.com",
        TRANSCRIPTION_MODEL: "voxtral-other",
      },
      {
        provider: "mistral",
        apiKey: "key",
        baseUrl: "https://mistral.example.com",
        model: "voxtral-other",
      },
    ],
    [
      "openai-compatible with no key",
      {
        TRANSCRIPTION_PROVIDER: "openai-compatible",
        TRANSCRIPTION_BASE_URL: "http://localhost:8000",
        TRANSCRIPTION_MODEL: "whisper-large-v3",
      },
      {
        provider: "openai-compatible",
        apiKey: undefined,
        baseUrl: "http://localhost:8000",
        model: "whisper-large-v3",
      },
    ],
    [
      "openai-compatible with a key",
      {
        TRANSCRIPTION_PROVIDER: "openai-compatible",
        TRANSCRIPTION_API_KEY: "key",
        TRANSCRIPTION_BASE_URL: "https://api.example.com",
        TRANSCRIPTION_MODEL: "whisper-1",
      },
      {
        provider: "openai-compatible",
        apiKey: "key",
        baseUrl: "https://api.example.com",
        model: "whisper-1",
      },
    ],
  ])("reads %s", (_, env, expected) => {
    expect(parseTranscriptionConfig(env)).toEqual(expected);
  });

  it.each<[string, TranscriptionEnv, string]>([
    [
      "mistral with no key",
      { TRANSCRIPTION_PROVIDER: "mistral" },
      'TRANSCRIPTION_API_KEY is required when TRANSCRIPTION_PROVIDER is "mistral".',
    ],
    [
      "mistral with a blank key",
      { TRANSCRIPTION_PROVIDER: "mistral", TRANSCRIPTION_API_KEY: "" },
      'TRANSCRIPTION_API_KEY is required when TRANSCRIPTION_PROVIDER is "mistral".',
    ],
    [
      "openai-compatible with no base URL",
      {
        TRANSCRIPTION_PROVIDER: "openai-compatible",
        TRANSCRIPTION_MODEL: "whisper-1",
      },
      'TRANSCRIPTION_BASE_URL is required when TRANSCRIPTION_PROVIDER is "openai-compatible".',
    ],
    [
      "openai-compatible with no model",
      {
        TRANSCRIPTION_PROVIDER: "openai-compatible",
        TRANSCRIPTION_BASE_URL: "http://localhost:8000",
      },
      'TRANSCRIPTION_MODEL is required when TRANSCRIPTION_PROVIDER is "openai-compatible".',
    ],
    [
      "an unknown provider",
      { TRANSCRIPTION_PROVIDER: "whisper" },
      'TRANSCRIPTION_PROVIDER "whisper" is not a known provider.',
    ],
  ])("refuses %s, naming the variable and the provider", (_, env, message) => {
    expect(() => parseTranscriptionConfig(env)).toThrow(
      TranscriptionConfigurationError,
    );
    expect(() => parseTranscriptionConfig(env)).toThrow(message);
  });
});

describe("isTranscriptionEnabled", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is false when no provider is set", () => {
    vi.stubEnv("TRANSCRIPTION_PROVIDER", undefined);
    vi.stubEnv("TRANSCRIPTION_API_KEY", "key");

    expect(isTranscriptionEnabled()).toBe(false);
  });

  it("is true when a provider is configured", () => {
    vi.stubEnv("TRANSCRIPTION_PROVIDER", "mistral");
    vi.stubEnv("TRANSCRIPTION_API_KEY", "key");

    expect(isTranscriptionEnabled()).toBe(true);
  });

  it("throws, as the startup check does, on an incomplete configuration", () => {
    vi.stubEnv("TRANSCRIPTION_PROVIDER", "openai-compatible");
    vi.stubEnv("TRANSCRIPTION_BASE_URL", undefined);
    vi.stubEnv("TRANSCRIPTION_MODEL", undefined);

    expect(() => isTranscriptionEnabled()).toThrow("TRANSCRIPTION_BASE_URL");
  });
});
