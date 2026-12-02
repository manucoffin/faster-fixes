import type { TranscriptionConfig } from "./config";
import {
  type AdapterOptions,
  appendAudioFile,
  sendTranscriptionRequest,
} from "./send-transcription-request";
import type { Transcriber } from "./transcriber";

/** The OpenAI transcription shape: a local Whisper server or a hosted endpoint. */
export function createOpenAiCompatibleTranscriber(
  config: TranscriptionConfig,
  options: AdapterOptions,
): Transcriber {
  const url = `${config.baseUrl.replace(/\/+$/, "")}/v1/audio/transcriptions`;
  const headers: Record<string, string> = config.apiKey
    ? { Authorization: `Bearer ${config.apiKey}` }
    : {};
  return {
    transcribe: (request) => {
      const form = new FormData();
      appendAudioFile(form, request);
      form.append("model", config.model);
      // `verbose_json` carries the timestamped segments and the detected language. No `language`:
      // the shape takes it as the language to use.
      form.append("response_format", "verbose_json");
      return sendTranscriptionRequest(url, { headers, body: form }, options);
    },
  };
}
