import { z } from "zod";

import type {
  ProviderSentence,
  TranscriptionRequest,
  TranscriptionResult,
} from "./transcriber";

export type AdapterOptions = {
  fetch: typeof fetch;
  timeoutMs: number;
};

// Both shapes answer in seconds: Mistral's and OpenAI's `verbose_json`.
const transcriptionAnswerSchema = z.object({
  text: z.string().nullish(),
  language: z.string().nullish(),
  segments: z
    .array(
      z.object({
        text: z.string(),
        start: z.number().nonnegative(),
        end: z.number().nonnegative(),
      }),
    )
    .nullish(),
});

const errorIdentifierSchema = z.string().regex(/^[\w.-]{1,80}$/);

const errorAnswerSchema = z.object({
  type: errorIdentifierSchema.optional().catch(undefined),
  code: errorIdentifierSchema.optional().catch(undefined),
  error: z
    .object({
      type: errorIdentifierSchema.optional().catch(undefined),
      code: errorIdentifierSchema.optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
});

const FILE_EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

/** The file part, named with an extension: some Whisper servers read the container from it. */
export function appendAudioFile(
  form: FormData,
  { audio, contentType }: TranscriptionRequest,
) {
  const mimeType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = FILE_EXTENSIONS[mimeType] ?? "bin";
  form.append(
    "file",
    new Blob([new Uint8Array(audio)], { type: contentType }),
    `recording.${extension}`,
  );
}

function isTimeout(error: unknown) {
  return (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  );
}

// An error answer names its kind in `type` or `code`, at the top level (Mistral) or under `error`
// (OpenAI). Only such an identifier is kept: a free-text message could quote the request.
async function readErrorKind(response: Response) {
  try {
    const parsed = errorAnswerSchema.safeParse(await response.json());
    if (!parsed.success) return undefined;
    const { data } = parsed;
    return data.error?.code ?? data.error?.type ?? data.code ?? data.type;
  } catch {
    return undefined;
  }
}

function isRetriableStatus(status: number) {
  return status === 408 || status === 429 || status >= 500;
}

function toSentences(
  segments: NonNullable<z.infer<typeof transcriptionAnswerSchema>["segments"]>,
): ProviderSentence[] {
  return segments
    .map((segment) => ({
      text: segment.text.trim(),
      startMs: Math.round(segment.start * 1000),
      endMs: Math.round(Math.max(segment.start, segment.end) * 1000),
    }))
    .filter((sentence) => sentence.text !== "")
    .sort((a, b) => a.startMs - b.startMs);
}

export async function sendTranscriptionRequest(
  url: string,
  init: { headers: Record<string, string>; body: FormData },
  { fetch, timeoutMs }: AdapterOptions,
): Promise<TranscriptionResult> {
  let text: string;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: init.headers,
      body: init.body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      const kind = await readErrorKind(response);
      return {
        ok: false,
        retriable: isRetriableStatus(response.status),
        reason: `HTTP ${response.status}${kind ? ` (${kind})` : ""}`,
      };
    }
    // Read inside the timeout: a body cut short is a retriable failure, not an unreadable answer.
    text = await response.text();
  } catch (error) {
    return {
      ok: false,
      retriable: true,
      reason: isTimeout(error)
        ? `timed out after ${timeoutMs} ms`
        : "network error",
    };
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, retriable: false, reason: "unreadable answer" };
  }
  const parsed = transcriptionAnswerSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, retriable: false, reason: "unreadable answer" };
  }

  const sentences = toSentences(parsed.data.segments ?? []);
  const hasText = (parsed.data.text ?? "").trim() !== "";
  if (sentences.length === 0 && hasText) {
    return {
      ok: false,
      retriable: false,
      reason: "text with no timestamped segments",
    };
  }

  const language = parsed.data.language?.trim() ?? "";
  return {
    ok: true,
    sentences,
    language: language === "" ? null : language,
  };
}
