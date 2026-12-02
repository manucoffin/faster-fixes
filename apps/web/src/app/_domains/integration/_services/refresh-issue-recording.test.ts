import { RECORDING_STEPS_VERSION } from "@/app/_domains/feedback";
import type { prisma } from "@workspace/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshIssueRecording } from "./refresh-issue-recording";

// A missing object: the events file cannot be read.
vi.mock("@/server/storage/objects", () => ({
  getStorageObject: vi.fn(async () => null),
}));

const STARTED_AT = 1_794_400_000_000;
const ENDED_AT = STARTED_AT + 108_000;

const db = {
  feedback: { update: vi.fn(async () => ({ id: "fb_1" })) },
} as unknown as typeof prisma;

const narrated = {
  id: "fb_1",
  videoId: null,
  selector: null,
  metadata: null,
  recording: { key: "recordings/fb_1.json.gz" },
  recordingDurationMs: 108_000,
  recordingFormatVersion: 2,
  recordingForm: "narrated",
  recordingSteps: {
    startedAt: STARTED_AT,
    endedAt: ENDED_AT,
    steps: [
      {
        type: "load",
        timestamp: STARTED_AT,
        offsetMs: STARTED_AT - ENDED_AT,
        label: "Page load",
        selector: null,
        detail: null,
      },
    ],
  },
  recordingStepsVersion: RECORDING_STEPS_VERSION,
  diagnosticTrail: {
    console: [
      { level: "error", message: "Save failed", timestamp: STARTED_AT + 1_000 },
    ],
    network: [],
  },
  // Never read by the service: present to prove it does not leak.
  transcript: {
    state: "ready",
    firstSentence: "The save button does nothing.",
    sentences: [
      {
        text: "The save button does nothing.",
        startedAt: STARTED_AT + 2_000,
        endedAt: STARTED_AT + 4_000,
      },
    ],
  },
};

describe("refreshIssueRecording", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_URL", "https://app.example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("gives a narrated Recording with a ready transcript a timeline with no sentence", async () => {
    const recording = await refreshIssueRecording(narrated, db);

    expect(recording).toMatchObject({
      form: "narrated",
      playerUrl: "https://app.example.com/inbox?feedbackId=fb_1&player=true",
      durationMs: 108_000,
      startedAt: STARTED_AT,
    });
    expect(recording?.timeline?.entries.map((entry) => entry.kind)).toEqual([
      "step",
      "console",
    ]);
    expect(JSON.stringify(recording)).not.toContain("does nothing");
  });

  it("yields nothing once the Recording was removed", async () => {
    expect(
      await refreshIssueRecording({ ...narrated, recording: null }, db),
    ).toBeNull();
  });

  it("yields no timeline when the events file cannot be read", async () => {
    const recording = await refreshIssueRecording(
      { ...narrated, recordingSteps: null, recordingStepsVersion: null },
      db,
    );

    expect(recording).toMatchObject({ form: "narrated", timeline: null });
  });

  it("calls an automatic Recording automatic", async () => {
    const recording = await refreshIssueRecording(
      { ...narrated, recordingForm: "automatic", recordingFormatVersion: 1 },
      db,
    );

    expect(recording?.form).toBe("automatic");
  });
});
