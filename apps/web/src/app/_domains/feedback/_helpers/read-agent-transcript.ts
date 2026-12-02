import {
  readTranscriptSentences,
  readTranscriptState,
  type TranscriptSentence,
  type TranscriptState,
} from "./get-transcript-sentences";

export type AgentTranscript = {
  state: TranscriptState;
  language: string | null;
  sentences: TranscriptSentence[];
};

/**
 * A stored transcript as the agent API returns it: `null` when there is none,
 * and sentences only once it is ready, whatever the row holds.
 */
export function readAgentTranscript(
  transcript: {
    state: string;
    language: string | null;
    sentences: unknown;
  } | null,
): AgentTranscript | null {
  if (!transcript) return null;
  const state = readTranscriptState(transcript.state);
  return {
    state,
    language: transcript.language,
    sentences:
      state === "ready" ? readTranscriptSentences(transcript.sentences) : [],
  };
}
