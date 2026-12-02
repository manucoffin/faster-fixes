import type { TranscriptState } from "@/app/_domains/feedback/_helpers/get-transcript-sentences";
import type { RecordingTimelineEntry } from "@/app/_domains/feedback/_helpers/merge-recording-timeline";
import { recordingLogVoiceStateLine } from "./recording-log";

// The transcript of a narrated Recording as the Feedback panel shows it, under
// the Recording row.

export type RecordingTranscriptAction = "retry" | "transcribe";

export type RecordingTranscriptNotice = {
  line: string;
  action: RecordingTranscriptAction | null;
};

/**
 * The line the panel shows in place of the transcript, with the button it
 * offers: "Retry" on an unavailable transcript, "Transcribe" on a Recording
 * with none on an instance that transcribes. `null` when the transcript is
 * ready, or when there is none on an instance that does not transcribe.
 */
export function recordingTranscriptNotice(
  transcript: { state: TranscriptState } | null,
  transcribes: boolean,
): RecordingTranscriptNotice | null {
  if (transcript === null) {
    return transcribes
      ? { line: "This recording has no transcript.", action: "transcribe" }
      : null;
  }
  const line = recordingLogVoiceStateLine(transcript.state);
  if (line === null) return null;
  return {
    line,
    action: transcript.state === "unavailable" ? "retry" : null,
  };
}

// The excerpt keeps the first sentences; the panel clamps it to a few lines.
const EXCERPT_SENTENCES = 3;

/**
 * The excerpt and the whole text of a ready transcript, built from the voice
 * entries of the playback read. `null` when it holds no sentence.
 */
export function recordingTranscriptText(
  entries: readonly RecordingTimelineEntry[],
): { excerpt: string; full: string } | null {
  const sentences = entries.flatMap((entry) =>
    entry.kind === "voice" ? [entry.sentence.text.trim()] : [],
  );
  const said = sentences.filter((text) => text.length > 0);
  if (said.length === 0) return null;
  return {
    excerpt: said.slice(0, EXCERPT_SENTENCES).join(" "),
    full: said.join(" "),
  };
}
