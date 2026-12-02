import { z } from "zod";

import type { AudioMapPart } from "./remux-audio-segments";

const AudioMapSchema = z.array(
  z.object({
    offsetMs: z.number(),
    startedAt: z.number(),
    durationMs: z.number(),
  }),
);

/** The audio map stored on the Feedback, `null` when absent or not readable. */
export function readAudioMap(value: unknown): AudioMapPart[] | null {
  const parsed = AudioMapSchema.safeParse(value);
  if (!parsed.success || parsed.data.length === 0) return null;
  return parsed.data;
}

const TRANSCRIPT_STATES = ["pending", "ready", "empty", "unavailable"] as const;

export type TranscriptState = (typeof TRANSCRIPT_STATES)[number];

/** A stored transcript state; an unknown one reads as unavailable. */
export function readTranscriptState(value: string): TranscriptState {
  return (TRANSCRIPT_STATES as readonly string[]).includes(value)
    ? (value as TranscriptState)
    : "unavailable";
}

const TranscriptSentencesSchema = z.array(
  z.object({ text: z.string(), startedAt: z.number(), endedAt: z.number() }),
);

/** The stored sentences of a transcript, empty when not readable. */
export function readTranscriptSentences(value: unknown): TranscriptSentence[] {
  const parsed = TranscriptSentencesSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** A sentence as the provider returned it, on the joined file's clock. */
type FileSentence = { text: string; startMs: number; endMs: number };

/** A stored transcript sentence, its instants in epoch milliseconds on the Recording's wall clock. */
export type TranscriptSentence = {
  text: string;
  startedAt: number;
  endedAt: number;
};

// The last part starting at or before the instant, the first part before it.
function findPart(
  [first, ...rest]: readonly [AudioMapPart, ...AudioMapPart[]],
  fileMs: number,
) {
  let found = first;
  for (const part of rest) {
    if (part.offsetMs <= fileMs) found = part;
  }
  return found;
}

/**
 * The provider's segments as stored sentences: text trimmed, blank ones
 * dropped, in time order, each instant moved from the joined file's clock to
 * the Recording's wall clock through the part its start falls in. A sentence
 * that runs over the end of its part ends with that part, so a page-load gap
 * is never counted as speech.
 */
export function getTranscriptSentences(
  sentences: readonly FileSentence[],
  audioMap: readonly AudioMapPart[],
): TranscriptSentence[] {
  const [first, ...rest] = audioMap;
  if (!first) return [];
  return sentences
    .map((sentence) => ({ ...sentence, text: sentence.text.trim() }))
    .filter((sentence) => sentence.text !== "")
    .sort((a, b) => a.startMs - b.startMs)
    .map((sentence) => {
      const part = findPart([first, ...rest], sentence.startMs);
      const partEndMs = part.offsetMs + part.durationMs;
      const startMs = Math.min(
        Math.max(sentence.startMs, part.offsetMs),
        partEndMs,
      );
      const endMs = Math.max(startMs, Math.min(sentence.endMs, partEndMs));
      return {
        text: sentence.text,
        startedAt: part.startedAt + (startMs - part.offsetMs),
        endedAt: part.startedAt + (endMs - part.offsetMs),
      };
    });
}
