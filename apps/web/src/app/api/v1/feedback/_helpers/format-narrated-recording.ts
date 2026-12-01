type RecordingFormRow = {
  recordingForm: string | null;
  recordingDurationMs: number | null;
};

/**
 * What the Widget needs to label a Feedback about a narrated Recording, or
 * null for any other Feedback, an automatic Recording included.
 */
export function formatNarratedRecording({
  recordingForm,
  recordingDurationMs,
}: RecordingFormRow) {
  if (recordingForm !== "narrated" || recordingDurationMs === null) {
    return null;
  }
  return { durationMs: recordingDurationMs };
}
