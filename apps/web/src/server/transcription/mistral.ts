import type { TranscriptionConfig } from "./config";
import {
  type AdapterOptions,
  appendAudioFile,
  sendTranscriptionRequest,
} from "./send-transcription-request";
import type { Transcriber } from "./transcriber";

/** Mistral's transcription endpoint, on the EU host by default (ADR-0028). */
export function createMistralTranscriber(
  config: TranscriptionConfig,
  options: AdapterOptions,
): Transcriber {
  const url = `${config.baseUrl.replace(/\/+$/, "")}/v1/audio/transcriptions`;
  return {
    transcribe: (request) => {
      const form = new FormData();
      appendAudioFile(form, request);
      form.append("model", config.model);
      form.append("timestamp_granularities", "segment");
      // No `language`: #565 found Mistral drops the segments when it is sent. Without it the language
      // is detected, though Mistral returns it as `null` today.
      return sendTranscriptionRequest(
        url,
        {
          headers: { Authorization: `Bearer ${config.apiKey ?? ""}` },
          body: form,
        },
        options,
      );
    },
  };
}
