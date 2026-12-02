import type { RecordingTimelineEntry } from "@/app/_domains/feedback/_helpers/merge-recording-timeline";
import realRecording from "@/app/_domains/feedback/_helpers/read-recording-steps.real-recording.json";
import { RECORDING_STEPS_VERSION } from "@/app/_domains/feedback/_helpers/read-recording-steps";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { PAGE_SESSION_TAG } from "@/app/_domains/feedback/_helpers/recording-format";
import { gzipSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRecordingPlayback } from "./get-recording-playback";

const { getStorageObjectDouble } = vi.hoisted(() => ({
  getStorageObjectDouble: vi.fn(),
}));
vi.mock("@/server/storage/objects", () => ({
  getStorageObject: getStorageObjectDouble,
}));
vi.mock("@/server/storage/get-signed-asset-url", () => ({
  getSignedAssetUrl: vi.fn(),
}));

type FakeDb = NonNullable<Parameters<typeof getRecordingPlayback>[1]>;

const FEEDBACK_ID = "feedback_1";
const USER_ID = "user_1";
const CREATED_AT = new Date("2026-11-04T09:12:33.000Z");

const timestamps = realRecording.map(({ timestamp }) => timestamp);
const startedAt = Math.min(...timestamps);
const endedAt = Math.max(...timestamps);

const diagnosticTrail = {
  console: [
    { level: "error", message: "Save failed", timestamp: endedAt - 500 },
    { level: "log", message: "Typing", timestamp: endedAt + 2_000 },
  ],
  network: [
    {
      method: "POST",
      url: "/api/save",
      status: 500,
      duration: 80,
      timestamp: endedAt - 600,
    },
  ],
};

function feedbackRow(overrides: Record<string, unknown> = {}) {
  return {
    id: FEEDBACK_ID,
    selector: "#save",
    metadata: { elementDescription: 'button "Save"' },
    diagnosticTrail,
    createdAt: CREATED_AT,
    recording: { key: "recordings/feedback.json.gz" },
    recordingDurationMs: endedAt - startedAt,
    recordingFormatVersion: 1,
    recordingForm: "automatic",
    recordingSteps: null,
    recordingStepsVersion: null,
    transcript: null,
    joinedAudioId: null,
    audioMap: null,
    project: { organizationId: "organization_1" },
    ...overrides,
  };
}

/** One Feedback row whose cache columns follow the service's writes. */
function fakeDb({
  row = feedbackRow() as Record<string, unknown> | null,
  membership = { id: "member_1" } as { id: string } | null,
} = {}) {
  const db = {
    feedback: {
      findUnique: vi.fn(async () => (row ? { ...row } : null)),
      update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        row = { ...row, ...data };
        return { id: FEEDBACK_ID };
      }),
    },
    member: { findFirst: vi.fn().mockResolvedValue(membership) },
  };
  return { db: db as unknown as FakeDb, row: () => row };
}

const input = { feedbackId: FEEDBACK_ID, userId: USER_ID };

beforeEach(() => {
  vi.clearAllMocks();
  getStorageObjectDouble.mockResolvedValue(
    gzipSync(JSON.stringify(realRecording)),
  );
});

describe("getRecordingPlayback", () => {
  it("gives a Member the merged entries, the duration, the clock bounds and the readable flag", async () => {
    const { db } = fakeDb();

    const playback = await getRecordingPlayback(input, db);

    expect(playback).toMatchObject({
      readable: true,
      durationMs: endedAt - startedAt,
      formatVersion: 1,
      startedAt,
      endedAt,
    });
    const kinds = playback.entries.map((entry) => entry.kind);
    expect(kinds).toContain("network");
    expect(kinds).toContain("console");
    expect(playback.entries.at(-1)).toMatchObject({
      kind: "step",
      offsetMs: 0,
      step: { type: "selection", label: 'button "Save"', selector: "#save" },
    });
    const times = playback.entries.map((entry) => entry.timestamp);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    // The network entry sits at the start of its request.
    expect(
      playback.entries.find((entry) => entry.kind === "network")?.timestamp,
    ).toBe(endedAt - 600);
  });

  it("does not cap the entries", async () => {
    const many = Array.from({ length: 300 }, (_, index) => ({
      level: "log",
      message: `log ${index}`,
      timestamp: startedAt + index,
    }));
    const { db } = fakeDb({
      row: feedbackRow({ diagnosticTrail: { console: many, network: [] } }),
    });

    const playback = await getRecordingPlayback(input, db);

    expect(
      playback.entries.filter((entry) => entry.kind === "console"),
    ).toHaveLength(300);
  });

  it("caches the steps on the first call and reads the cache, not storage, on the second", async () => {
    const { db, row } = fakeDb();

    const first = await getRecordingPlayback(input, db);
    expect(row()).toMatchObject({
      recordingStepsVersion: RECORDING_STEPS_VERSION,
    });
    const second = await getRecordingPlayback(input, db);

    expect(getStorageObjectDouble).toHaveBeenCalledTimes(1);
    expect(second).toEqual(first);
  });

  it("answers an unreadable file with the Diagnostic Trail's entries and the readable flag off", async () => {
    getStorageObjectDouble.mockResolvedValue(Buffer.from("not gzip"));
    const { db } = fakeDb();

    const playback = await getRecordingPlayback(input, db);

    expect(playback).toMatchObject({
      readable: false,
      durationMs: endedAt - startedAt,
      startedAt: null,
      endedAt: null,
    });
    expect(
      playback.entries.map((entry) => [entry.kind, entry.timestamp]),
    ).toEqual([
      ["network", endedAt - 600],
      ["console", endedAt - 500],
      ["console", endedAt + 2_000],
    ]);
    expect(playback.entries[0]?.offsetMs).toBe(
      endedAt - 600 - CREATED_AT.getTime(),
    );
  });

  it("refuses a Feedback without a Recording", async () => {
    const { db } = fakeDb({
      row: feedbackRow({
        recording: null,
        recordingDurationMs: null,
        recordingFormatVersion: null,
      }),
    });

    await expect(getRecordingPlayback(input, db)).rejects.toThrow(
      new NotFoundError("Recording not found."),
    );
    expect(getStorageObjectDouble).not.toHaveBeenCalled();
  });

  it("refuses a user who is not a Member of the Feedback's Organization", async () => {
    const { db } = fakeDb({ membership: null });

    await expect(getRecordingPlayback(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(getStorageObjectDouble).not.toHaveBeenCalled();
  });

  it("reports a Feedback that does not exist as not found", async () => {
    const { db } = fakeDb({ row: null });

    await expect(getRecordingPlayback(input, db)).rejects.toThrow(
      new NotFoundError("Feedback not found."),
    );
  });
});

describe("getRecordingPlayback of a narrated Recording", () => {
  const START = 1_794_400_000_000;
  // rrweb opens each page with its meta event and full snapshot; the Widget
  // writes the page-session marker right after the snapshot.
  const page = (at: number, navigationType: string) => [
    { type: 4, timestamp: START + at, data: { href: "https://app.example/" } },
    {
      type: 2,
      timestamp: START + at,
      data: {
        node: { id: 1, type: 0, childNodes: [] },
        initialOffset: { left: 0, top: 0 },
      },
    },
    {
      type: 5,
      timestamp: START + at,
      data: { tag: PAGE_SESSION_TAG, payload: { navigationType } },
    },
  ];
  const scroll = (at: number, y: number) => ({
    type: 3,
    timestamp: START + at,
    data: { source: 3, id: 1, x: 0, y },
  });
  // Three pages: the second load comes 1.6 s after the last scroll of the
  // first page, the third 0.5 s after the last scroll of the second.
  const narratedFile = [
    ...page(0, "load"),
    scroll(1_000, 400),
    ...page(2_600, "load"),
    scroll(3_000, 200),
    ...page(3_500, "reload"),
    scroll(5_000, 600),
  ];
  const narratedTrail = {
    console: [
      { level: "warn", message: "Before the start", timestamp: START - 4_000 },
      { level: "error", message: "Save failed", timestamp: START + 2_000 },
      { level: "log", message: "After the stop", timestamp: START + 9_000 },
    ],
    network: [
      {
        method: "GET",
        url: "/api/cart",
        status: 200,
        duration: 40,
        timestamp: START + 3_200,
      },
    ],
  };

  function entryName(entry: RecordingTimelineEntry) {
    if (entry.kind === "step") return entry.step.type;
    if (entry.kind === "console") return entry.entry.message;
    if (entry.kind === "voice") return entry.sentence.text;
    return entry.entry.url;
  }

  function narratedRow(overrides: Record<string, unknown> = {}) {
    return feedbackRow({
      selector: null,
      metadata: null,
      diagnosticTrail: narratedTrail,
      recordingForm: "narrated",
      recordingFormatVersion: 2,
      recordingDurationMs: 5_000,
      ...overrides,
    });
  }

  beforeEach(() => {
    getStorageObjectDouble.mockResolvedValue(
      gzipSync(JSON.stringify(narratedFile)),
    );
  });

  it("returns the form, and the steps and the whole Trail in time order with no Selection step", async () => {
    const { db } = fakeDb({ row: narratedRow() });

    const playback = await getRecordingPlayback(input, db);

    expect(playback).toMatchObject({
      form: "narrated",
      readable: true,
      startedAt: START,
      endedAt: START + 5_000,
    });
    expect(
      playback.entries.map((entry) => [
        entry.kind,
        entryName(entry),
        entry.timestamp - START,
      ]),
    ).toEqual([
      ["console", "Before the start", -4_000],
      ["step", "load", 0],
      ["step", "scroll", 1_000],
      ["console", "Save failed", 2_000],
      ["step", "load", 2_600],
      ["step", "scroll", 3_000],
      ["network", "/api/cart", 3_200],
      ["step", "load", 3_500],
      ["step", "scroll", 5_000],
      ["console", "After the stop", 9_000],
    ]);
    // Timed from the end of the Recording: an entry after the stop is positive.
    expect(playback.entries.at(-1)?.offsetMs).toBe(4_000);
  });

  it("gives a Recording that crossed two page loads three load steps, the last two with their gap", async () => {
    const { db } = fakeDb({ row: narratedRow() });

    const playback = await getRecordingPlayback(input, db);

    const loads = playback.entries.flatMap((entry) =>
      entry.kind === "step" && entry.step.type === "load" ? [entry.step] : [],
    );
    expect(loads.map(({ label, gapMs }) => [label, gapMs])).toEqual([
      ["Page loaded", undefined],
      ["Page loaded", 1_600],
      ["Page reloaded", 500],
    ]);
  });

  it("answers an unreadable file with the whole Trail and the readable flag off", async () => {
    getStorageObjectDouble.mockResolvedValue(Buffer.from("not gzip"));
    const { db } = fakeDb({ row: narratedRow() });

    const playback = await getRecordingPlayback(input, db);

    expect(playback).toMatchObject({ form: "narrated", readable: false });
    expect(playback.entries.map((entry) => entry.kind)).toEqual([
      "console",
      "console",
      "network",
      "console",
    ]);
  });

  const sentences = [
    {
      text: "The cart is empty.",
      startedAt: START + 500,
      endedAt: START + 1_800,
    },
    {
      text: "After the reload.",
      startedAt: START + 3_600,
      endedAt: START + 4_400,
    },
  ];
  const readyTranscript = { state: "ready", sentences };

  it("returns a ready transcript's sentences as voice entries, in time order with the steps and the Trail", async () => {
    const { db } = fakeDb({
      row: narratedRow({ transcript: readyTranscript }),
    });

    const playback = await getRecordingPlayback(input, db, true);

    expect(playback).toMatchObject({
      transcript: { state: "ready" },
      transcribes: true,
    });
    expect(playback.transcript).not.toHaveProperty("sentences");
    expect(
      playback.entries.map((entry) => [
        entry.kind,
        entryName(entry),
        entry.timestamp - START,
      ]),
    ).toEqual([
      ["console", "Before the start", -4_000],
      ["step", "load", 0],
      ["voice", "The cart is empty.", 500],
      ["step", "scroll", 1_000],
      ["console", "Save failed", 2_000],
      ["step", "load", 2_600],
      ["step", "scroll", 3_000],
      ["network", "/api/cart", 3_200],
      ["step", "load", 3_500],
      ["voice", "After the reload.", 3_600],
      ["step", "scroll", 5_000],
      ["console", "After the stop", 9_000],
    ]);
    expect(
      playback.entries.find((entry) => entry.kind === "voice"),
    ).toMatchObject({ sentence: sentences[0], offsetMs: 500 - 5_000 });
  });

  it.each(["pending", "empty", "unavailable"])(
    "returns a %s transcript's state with no voice entry",
    async (state) => {
      const { db } = fakeDb({
        row: narratedRow({ transcript: { state, sentences: [] } }),
      });

      const playback = await getRecordingPlayback(input, db, true);

      expect(playback.transcript).toEqual({ state });
      expect(playback.entries.some((entry) => entry.kind === "voice")).toBe(
        false,
      );
    },
  );

  it.each([true, false])(
    "returns no transcript when there is none, with the instance flag %s",
    async (transcribes) => {
      const { db } = fakeDb({ row: narratedRow({ transcript: null }) });

      const playback = await getRecordingPlayback(input, db, transcribes);

      expect(playback).toMatchObject({ transcript: null, transcribes });
    },
  );

  it("passes the instance flag off with a transcript", async () => {
    const { db } = fakeDb({
      row: narratedRow({ transcript: readyTranscript }),
    });

    const playback = await getRecordingPlayback(input, db, false);

    expect(playback).toMatchObject({
      transcript: { state: "ready" },
      transcribes: false,
    });
  });

  it("returns the voice: the joined file and its audio map", async () => {
    const audioMap = [
      { offsetMs: 0, startedAt: START, durationMs: 1_000 },
      { offsetMs: 1_000, startedAt: START + 2_600, durationMs: 2_400 },
    ];
    const { db } = fakeDb({
      row: narratedRow({ joinedAudioId: "asset_audio", audioMap }),
    });

    const playback = await getRecordingPlayback(input, db);

    expect(playback.voice).toEqual({ isJoined: true, audioMap });
  });

  it("has no joined file while the segments remain unjoined", async () => {
    const { db } = fakeDb({
      row: narratedRow({
        joinedAudioId: null,
        audioMap: null,
        audioSegments: [{ id: "segment_1" }, { id: "segment_2" }],
      }),
    });

    const playback = await getRecordingPlayback(input, db);

    expect(playback.voice).toEqual({ isJoined: false, audioMap: [] });
  });

  it("counts a joined file with no readable audio map as missing", async () => {
    const { db } = fakeDb({
      row: narratedRow({ joinedAudioId: "asset_audio", audioMap: [] }),
    });

    const playback = await getRecordingPlayback(input, db);

    expect(playback.voice).toEqual({ isJoined: false, audioMap: [] });
  });

  it("answers an unreadable file with the Trail and the sentences", async () => {
    getStorageObjectDouble.mockResolvedValue(Buffer.from("not gzip"));
    const { db } = fakeDb({
      row: narratedRow({ transcript: readyTranscript }),
    });

    const playback = await getRecordingPlayback(input, db, true);

    expect(playback.readable).toBe(false);
    expect(playback.entries.map(entryName)).toEqual([
      "Before the start",
      "The cart is empty.",
      "Save failed",
      "/api/cart",
      "After the reload.",
      "After the stop",
    ]);
  });

  it("returns the left-out counts the Trail carries", async () => {
    const { db } = fakeDb({
      row: narratedRow({
        diagnosticTrail: {
          ...narratedTrail,
          leftOut: { console: 30, network: 12 },
        },
      }),
    });

    const playback = await getRecordingPlayback(input, db);

    expect(playback.leftOut).toEqual({ console: 30, network: 12 });
  });

  it("returns no left-out counts when the Trail carries none", async () => {
    const { db } = fakeDb({ row: narratedRow() });

    const playback = await getRecordingPlayback(input, db);

    expect(playback.leftOut).toBeNull();
  });

  it("returns a repeated console entry once, with its count", async () => {
    const { db } = fakeDb({
      row: narratedRow({
        diagnosticTrail: {
          console: [
            {
              level: "error",
              message: "Retrying",
              timestamp: START + 2_000,
              count: 12,
            },
          ],
          network: [],
        },
      }),
    });

    const playback = await getRecordingPlayback(input, db);

    const consoleEntries = playback.entries.filter(
      (entry) => entry.kind === "console",
    );
    expect(consoleEntries).toHaveLength(1);
    expect(consoleEntries[0]).toMatchObject({ entry: { count: 12 } });
  });

  it("refuses a non-Member before anything is read", async () => {
    const { db } = fakeDb({ row: narratedRow(), membership: null });

    await expect(getRecordingPlayback(input, db)).rejects.toThrow(
      new ForbiddenError("Access denied."),
    );
    expect(getStorageObjectDouble).not.toHaveBeenCalled();
    expect(db.feedback.update).not.toHaveBeenCalled();
  });

  it("reports a removed narrated Recording as not found", async () => {
    const { db } = fakeDb({
      row: narratedRow({
        recording: null,
        recordingDurationMs: null,
        recordingFormatVersion: null,
      }),
    });

    await expect(getRecordingPlayback(input, db)).rejects.toThrow(
      new NotFoundError("Recording not found."),
    );
    expect(getStorageObjectDouble).not.toHaveBeenCalled();
  });
});

describe("getRecordingPlayback of an automatic Recording", () => {
  it("answers the automatic form", async () => {
    const { db } = fakeDb();

    const playback = await getRecordingPlayback(input, db);

    expect(playback.form).toBe("automatic");
    expect(playback.leftOut).toBeNull();
  });

  it("has no voice, even with audio columns set", async () => {
    const { db } = fakeDb({
      row: feedbackRow({
        joinedAudioId: "asset_audio",
        audioMap: [{ offsetMs: 0, startedAt, durationMs: 1_000 }],
      }),
    });

    const playback = await getRecordingPlayback(input, db);

    expect(playback.voice).toBeNull();
  });

  it("has no transcript", async () => {
    const { db } = fakeDb();

    const playback = await getRecordingPlayback(input, db, true);

    expect(playback.transcript).toBeNull();
    expect(playback.entries.some((entry) => entry.kind === "voice")).toBe(
      false,
    );
  });
});
