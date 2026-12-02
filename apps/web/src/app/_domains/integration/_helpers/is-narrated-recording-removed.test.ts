import { describe, expect, it } from "vitest";
import { isNarratedRecordingRemoved } from "./is-narrated-recording-removed";

describe("isNarratedRecordingRemoved", () => {
  const recording = { key: "recordings/fb_1.json.gz" };

  it("is true only for a narrated form with no Recording left", () => {
    expect(
      isNarratedRecordingRemoved({
        recordingForm: "narrated",
        recording: null,
      }),
    ).toBe(true);
    expect(
      isNarratedRecordingRemoved({ recordingForm: "narrated", recording }),
    ).toBe(false);
    expect(
      isNarratedRecordingRemoved({
        recordingForm: "automatic",
        recording: null,
      }),
    ).toBe(false);
    expect(
      isNarratedRecordingRemoved({ recordingForm: null, recording: null }),
    ).toBe(false);
  });
});
