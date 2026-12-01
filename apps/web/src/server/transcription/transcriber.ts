import type { TranscriptionConfig } from "./config";
import { createMistralTranscriber } from "./mistral";
import { createOpenAiCompatibleTranscriber } from "./openai-compatible";

// The route serving background jobs stops at 60 s (`maxDuration`) and Inngest checkpoints at 50 s,
// so an attempt must end before. #565 measured 8 s for a five-minute file: 45 s leaves over five times that.
export const TRANSCRIPTION_TIMEOUT_MS = 45_000;

export type TranscriptionRequest = {
  audio: Uint8Array;
  contentType: string;
  /** Handed over but never sent: both provider shapes would force it as the language. */
  languageHint: string | null;
};

/** One provider segment, on the joined file's clock. */
export type ProviderSentence = {
  text: string;
  startMs: number;
  endMs: number;
};

export type TranscriptionResult =
  | { ok: true; sentences: ProviderSentence[]; language: string | null }
  | {
      ok: false;
      /** Whether another attempt may succeed: a network error, a timeout, a rate limit, a server error. */
      retriable: boolean;
      /** Safe to log: never carries the audio or a sentence. */
      reason: string;
    };

export type Transcriber = {
  transcribe: (request: TranscriptionRequest) => Promise<TranscriptionResult>;
};

export type TranscriberOptions = {
  fetch?: typeof fetch;
  timeoutMs?: number;
};

export function createTranscriber(
  config: TranscriptionConfig,
  options: TranscriberOptions = {},
): Transcriber {
  const adapterOptions = {
    fetch: options.fetch ?? fetch,
    timeoutMs: options.timeoutMs ?? TRANSCRIPTION_TIMEOUT_MS,
  };
  if (config.provider === "mistral") {
    return createMistralTranscriber(config, adapterOptions);
  }
  return createOpenAiCompatibleTranscriber(config, adapterOptions);
}
