import { RECORDING_STEPS_VERSION } from "@/app/_domains/feedback";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  type FeedbackWithRecording,
  refreshFeedbackRecordingSteps,
} from "./refresh-feedback-recording-steps";

const { getStorageObjectDouble } = vi.hoisted(() => ({
  getStorageObjectDouble: vi.fn(),
}));
vi.mock("@/server/storage/objects", () => ({
  getStorageObject: getStorageObjectDouble,
}));

type FakeDb = NonNullable<Parameters<typeof refreshFeedbackRecordingSteps>[1]>;

const startedAt = 1_794_400_000_000;
const endedAt = startedAt + 5_000;

// A page with one button, as rrweb serializes it.
const fullSnapshot = (timestamp: number) => ({
  type: 2,
  timestamp,
  data: {
    node: {
      id: 1,
      type: 0,
      childNodes: [
        {
          id: 2,
          type: 2,
          tagName: "button",
          attributes: {},
          childNodes: [{ id: 3, type: 3, textContent: "Save" }],
        },
      ],
    },
    initialOffset: { left: 0, top: 0 },
  },
});
const pageSession = (timestamp: number, navigationType: string) => ({
  type: 5,
  timestamp,
  data: { tag: "fasterfixes/page-session", payload: { navigationType } },
});
const events = [
  fullSnapshot(startedAt),
  pageSession(startedAt, "load"),
  {
    type: 3,
    timestamp: startedAt + 1_000,
    data: { source: 2, type: 2, id: 2 },
  },
  fullSnapshot(startedAt + 3_000),
  pageSession(startedAt + 3_000, "reload"),
  { type: 3, timestamp: endedAt, data: { source: 2, type: 2, id: 2 } },
];

function feedback(
  overrides: Partial<FeedbackWithRecording> = {},
): FeedbackWithRecording {
  return {
    id: "feedback_1",
    selector: "#save",
    metadata: { elementDescription: 'button "Save"' },
    recording: { key: "recordings/feedback.json.gz" },
    recordingDurationMs: endedAt - startedAt,
    recordingFormatVersion: 2,
    recordingForm: "narrated",
    recordingSteps: null,
    recordingStepsVersion: null,
    ...overrides,
  };
}

function fakeDb() {
  const update = vi.fn().mockResolvedValue({ id: "feedback_1" });
  return { db: { feedback: { update } } as unknown as FakeDb, update };
}

beforeEach(() => {
  vi.clearAllMocks();
  getStorageObjectDouble.mockResolvedValue(gzipSync(JSON.stringify(events)));
});

describe("refreshFeedbackRecordingSteps", () => {
  it("derives a narrated Recording's steps with no Selection step, and caches them", async () => {
    const { db, update } = fakeDb();

    const recording = await refreshFeedbackRecordingSteps(feedback(), db);

    expect(recording).toMatchObject({ readable: true, startedAt, endedAt });
    expect(
      recording?.steps.map(({ type, label, gapMs }) => [type, label, gapMs]),
    ).toEqual([
      ["load", "Page loaded", undefined],
      ["click", 'button "Save"', undefined],
      ["load", "Page reloaded", 2_000],
      ["click", 'button "Save"', undefined],
    ]);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          recordingStepsVersion: RECORDING_STEPS_VERSION,
        }) as unknown,
      }),
    );
  });

  it("derives an automatic Recording's steps ending with the Selection", async () => {
    const { db } = fakeDb();

    const recording = await refreshFeedbackRecordingSteps(
      feedback({ recordingForm: "automatic", recordingFormatVersion: 1 }),
      db,
    );

    expect(recording?.steps.at(-1)).toMatchObject({
      type: "selection",
      selector: "#save",
    });
  });

  it("derives again steps cached under the previous version", async () => {
    const { db, update } = fakeDb();
    const stale = {
      startedAt,
      endedAt,
      steps: [
        {
          type: "selection",
          timestamp: endedAt,
          offsetMs: 0,
          label: 'button "Save"',
          selector: "#save",
          detail: null,
        },
      ],
    };

    const recording = await refreshFeedbackRecordingSteps(
      feedback({
        recordingSteps: stale,
        recordingStepsVersion: RECORDING_STEPS_VERSION - 1,
      }),
      db,
    );

    expect(getStorageObjectDouble).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(recording?.steps.map(({ type }) => type)).not.toContain("selection");
  });

  it("reads steps cached under the current version, a load gap included, without the file", async () => {
    const { db } = fakeDb();
    const cached = {
      startedAt,
      endedAt,
      steps: [
        {
          type: "load",
          timestamp: endedAt,
          offsetMs: 0,
          label: "Page reloaded",
          selector: null,
          detail: null,
          gapMs: 1_600,
        },
      ],
    };

    const recording = await refreshFeedbackRecordingSteps(
      feedback({
        recordingSteps: cached,
        recordingStepsVersion: RECORDING_STEPS_VERSION,
      }),
      db,
    );

    expect(getStorageObjectDouble).not.toHaveBeenCalled();
    expect(recording?.steps).toEqual(cached.steps);
  });
});
