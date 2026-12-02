import { readFileSync } from "node:fs";
import path from "node:path";

import type { prisma } from "@workspace/db";
import { ALL_FORMATS, BufferSource, Input } from "mediabunny";
import { afterEach, describe, expect, it, vi } from "vitest";

import { remuxAudioSegments } from "../_helpers/remux-audio-segments";
import {
  createJoinedAudio,
  type CreateJoinedAudioDeps,
  type JoinedAudioStorage,
} from "./create-joined-audio";

const FIXTURES = path.join(
  import.meta.dirname,
  "../_helpers/remux-audio-segments.fixtures",
);
const FEEDBACK_ID = "feedback_narrated_1";
const PROJECT_ID = "project_1";

type FixtureManifest = { segments: { file: string; startedAt: number }[] };

function readFixture(name: string) {
  const directory = path.join(FIXTURES, name);
  const manifest = JSON.parse(
    readFileSync(path.join(directory, "segments.json"), "utf8"),
  ) as FixtureManifest;
  return manifest.segments.map((segment) => ({
    bytes: readFileSync(path.join(directory, segment.file)),
    startedAt: segment.startedAt,
  }));
}

type FeedbackRow = {
  projectId: string;
  recordingId: string | null;
  recordingForm: string | null;
  joinedAudioId: string | null;
  joinedAudioContentType: string | null;
  joinedAudioDurationMs: number | null;
  audioMap: unknown;
};
type SegmentRow = {
  feedbackId: string;
  position: number;
  startedAt: Date;
  assetId: string;
};
type AssetRow = { key: string; mimeType: string; size: bigint };

// The tables the service touches, in memory, with a transaction that rolls
// every table back when its callback throws.
function createFakeDatabase() {
  let state = {
    feedback: new Map<string, FeedbackRow>(),
    segments: [] as SegmentRow[],
    assets: new Map<string, AssetRow>(),
  };
  let nextAssetId = 1;

  const snapshot = () => ({
    feedback: new Map(
      [...state.feedback].map(([id, row]) => [id, { ...row }] as const),
    ),
    segments: state.segments.map((row) => ({ ...row })),
    assets: new Map(state.assets),
  });

  const client = {
    feedback: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = state.feedback.get(where.id);
        if (!row) return null;
        return {
          projectId: row.projectId,
          recordingId: row.recordingId,
          recordingForm: row.recordingForm,
          joinedAudioId: row.joinedAudioId,
          audioSegments: state.segments
            .filter((segment) => segment.feedbackId === where.id)
            .sort((a, b) => a.position - b.position)
            .map((segment) => ({
              startedAt: segment.startedAt,
              asset: {
                id: segment.assetId,
                key: state.assets.get(segment.assetId)?.key ?? "",
              },
            })),
        };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: {
          id: string;
          recordingForm: string;
          recordingId: { not: null };
          joinedAudioId: null;
        };
        data: Partial<FeedbackRow>;
      }) => {
        const row = state.feedback.get(where.id);
        if (
          !row ||
          row.recordingForm !== where.recordingForm ||
          row.recordingId === null ||
          row.joinedAudioId !== where.joinedAudioId
        ) {
          return { count: 0 };
        }
        Object.assign(row, data);
        return { count: 1 };
      },
    },
    feedbackAudioSegment: {
      deleteMany: async ({ where }: { where: { feedbackId: string } }) => {
        state.segments = state.segments.filter(
          (segment) => segment.feedbackId !== where.feedbackId,
        );
        return { count: 0 };
      },
    },
    asset: {
      create: async ({ data }: { data: AssetRow }) => {
        const id = `asset_joined_${nextAssetId++}`;
        state.assets.set(id, {
          key: data.key,
          mimeType: data.mimeType,
          size: data.size,
        });
        return { id };
      },
      deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => {
        for (const id of where.id.in) state.assets.delete(id);
        return { count: where.id.in.length };
      },
    },
    $transaction: async <T>(run: (tx: unknown) => Promise<T>) => {
      const before = snapshot();
      try {
        return await run(client);
      } catch (error) {
        state = before;
        throw error;
      }
    },
  };

  return {
    db: client as unknown as typeof prisma,
    get state() {
      return state;
    },
    addNarratedFeedback(
      segments: { key: string; startedAt: number }[],
      overrides: Partial<FeedbackRow> = {},
    ) {
      state.feedback.set(FEEDBACK_ID, {
        projectId: PROJECT_ID,
        recordingId: "asset_events",
        recordingForm: "narrated",
        joinedAudioId: null,
        joinedAudioContentType: null,
        joinedAudioDurationMs: null,
        audioMap: null,
        ...overrides,
      });
      segments.forEach((segment, position) => {
        const assetId = `asset_segment_${position + 1}`;
        state.assets.set(assetId, {
          key: segment.key,
          mimeType: "audio/ogg",
          size: 0n,
        });
        state.segments.push({
          feedbackId: FEEDBACK_ID,
          position,
          startedAt: new Date(segment.startedAt),
          assetId,
        });
      });
    },
    deleteFeedback() {
      state.feedback.delete(FEEDBACK_ID);
      state.segments = state.segments.filter(
        (segment) => segment.feedbackId !== FEEDBACK_ID,
      );
    },
  };
}

function createStorageDouble() {
  const objects = new Map<string, Buffer>();
  const storage = {
    bucket: "uploads",
    provider: "local",
    get: vi.fn(async (key: string) => objects.get(key) ?? null),
    put: vi.fn<JoinedAudioStorage["put"]>(async ({ key, body }) => {
      objects.set(key, body);
    }),
    deleteMany: vi.fn(async (keys: string[]) => {
      for (const key of keys) objects.delete(key);
      return { errors: [] };
    }),
  } satisfies JoinedAudioStorage;
  return { storage, objects };
}

function setUp(
  fixture: string,
  { segmentCount }: { segmentCount?: number } = {},
) {
  const database = createFakeDatabase();
  const { storage, objects } = createStorageDouble();
  const segments = readFixture(fixture).slice(0, segmentCount);
  const stored = segments.map((segment, index) => {
    const key = `feedback-audio/${PROJECT_ID}/segment-${index + 1}`;
    objects.set(key, segment.bytes);
    return { key, startedAt: segment.startedAt };
  });
  database.addNarratedFeedback(stored);
  const deps: CreateJoinedAudioDeps = {
    db: database.db,
    storage,
    remux: remuxAudioSegments,
  };
  return { database, storage, objects, deps, segments: stored };
}

async function readCodec(bytes: Uint8Array) {
  using input = new Input({
    formats: ALL_FORMATS,
    source: new BufferSource(bytes),
  });
  const track = await input.getPrimaryAudioTrack();
  return await track?.getCodec();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createJoinedAudio", () => {
  it("joins several segments into one linked file and deletes the segments", async () => {
    const { database, objects, deps } = setUp("firefox-ogg");

    const result = await createJoinedAudio(FEEDBACK_ID, deps);

    expect(result.outcome).toBe("joined");
    const feedback = database.state.feedback.get(FEEDBACK_ID);
    const joinedAsset = database.state.assets.get(
      feedback?.joinedAudioId ?? "",
    );
    expect(joinedAsset?.key).toMatch(
      new RegExp(`^feedback-audio/${PROJECT_ID}/[0-9a-f-]+\\.webm$`),
    );
    expect(feedback?.joinedAudioContentType).toMatch(/^audio\/webm/);
    expect(joinedAsset?.mimeType).toBe(feedback?.joinedAudioContentType);
    expect(feedback?.joinedAudioDurationMs).toBeGreaterThan(40_000);
    expect(database.state.segments).toEqual([]);
    expect([...database.state.assets.keys()]).toEqual([
      feedback?.joinedAudioId,
    ]);
    expect([...objects.keys()]).toEqual([joinedAsset?.key]);
    const joinedBytes = objects.get(joinedAsset?.key ?? "");
    expect(joinedAsset?.size).toBe(BigInt(joinedBytes?.length ?? -1));
    expect(await readCodec(new Uint8Array(joinedBytes ?? []))).toBe("opus");
  });

  it("takes one segment down the same path", async () => {
    const { database, objects, deps } = setUp("chromium-webm", {
      segmentCount: 1,
    });

    const result = await createJoinedAudio(FEEDBACK_ID, deps);

    expect(result.outcome).toBe("joined");
    const feedback = database.state.feedback.get(FEEDBACK_ID);
    expect(feedback?.joinedAudioDurationMs).toBeGreaterThan(0);
    expect(feedback?.audioMap).toHaveLength(1);
    expect(database.state.segments).toEqual([]);
    expect(objects.size).toBe(1);
  });

  it("stores AAC in MP4 under the m4a extension", async () => {
    const { database, deps } = setUp("safari-mp4");

    await createJoinedAudio(FEEDBACK_ID, deps);

    const feedback = database.state.feedback.get(FEEDBACK_ID);
    const joinedAsset = database.state.assets.get(
      feedback?.joinedAudioId ?? "",
    );
    expect(feedback?.joinedAudioContentType).toMatch(/^audio\/mp4/);
    expect(joinedAsset?.key).toMatch(/\.m4a$/);
  });

  it("maps each part to its offset in the file and its start on the Recording's clock, across a gap", async () => {
    const { database, deps, segments } = setUp("firefox-ogg");

    await createJoinedAudio(FEEDBACK_ID, deps);

    const feedback = database.state.feedback.get(FEEDBACK_ID);
    const [first, second] = feedback?.audioMap as {
      offsetMs: number;
      startedAt: number;
      durationMs: number;
    }[];
    expect(first).toMatchObject({
      offsetMs: 0,
      startedAt: segments[0]?.startedAt,
    });
    expect(second).toMatchObject({
      offsetMs: first?.durationMs,
      startedAt: segments[1]?.startedAt,
    });
    // The page load between the segments is not in the file.
    expect((second?.startedAt ?? 0) - (first?.startedAt ?? 0)).toBeGreaterThan(
      first?.durationMs ?? Infinity,
    );
    expect(feedback?.joinedAudioDurationMs).toBe(
      (first?.durationMs ?? 0) + (second?.durationMs ?? 0),
    );
  });

  it("leaves every segment in place and links nothing when the remux fails", async () => {
    const { database, objects, storage, deps, segments } = setUp("firefox-ogg");
    const firstKey = segments[0]?.key ?? "";
    objects.set(
      firstKey,
      (objects.get(firstKey) ?? Buffer.alloc(0)).subarray(0, 200),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await createJoinedAudio(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "unreadable" });
    expect(database.state.feedback.get(FEEDBACK_ID)?.joinedAudioId).toBeNull();
    expect(database.state.segments).toHaveLength(2);
    expect(objects.size).toBe(2);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("runs the remux first on a manual try when no joined file exists", async () => {
    const { database, objects, deps, segments } = setUp("firefox-ogg");
    // The first run could not read the audio: the segments stayed.
    const firstKey = segments[0]?.key ?? "";
    const intact = objects.get(firstKey) ?? Buffer.alloc(0);
    objects.set(firstKey, intact.subarray(0, 200));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await createJoinedAudio(FEEDBACK_ID, deps);
    objects.set(firstKey, intact);
    const remux = vi.fn(remuxAudioSegments);

    const result = await createJoinedAudio(FEEDBACK_ID, { ...deps, remux });

    expect(remux).toHaveBeenCalledOnce();
    expect(result.outcome).toBe("joined");
    expect(
      database.state.feedback.get(FEEDBACK_ID)?.joinedAudioId,
    ).not.toBeNull();
    expect(database.state.segments).toEqual([]);
  });

  it("throws a storage error for the job to retry, writing nothing", async () => {
    const { database, storage, deps } = setUp("firefox-ogg");
    storage.get.mockRejectedValueOnce(new Error("Storage unavailable."));

    await expect(createJoinedAudio(FEEDBACK_ID, deps)).rejects.toThrow(
      "Storage unavailable.",
    );
    expect(database.state.feedback.get(FEEDBACK_ID)?.joinedAudioId).toBeNull();
    expect(database.state.segments).toHaveLength(2);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("stores nothing on a second call once the joined file is linked", async () => {
    const { database, objects, storage, deps } = setUp("firefox-ogg");
    await createJoinedAudio(FEEDBACK_ID, deps);
    const linked = { ...database.state.feedback.get(FEEDBACK_ID) };
    storage.put.mockClear();

    const result = await createJoinedAudio(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "already-joined" });
    expect(storage.put).not.toHaveBeenCalled();
    expect(database.state.feedback.get(FEEDBACK_ID)).toEqual(linked);
    expect(objects.size).toBe(1);
  });

  it("ends with no error and stores nothing when the Feedback is gone before the run", async () => {
    const { database, storage, deps } = setUp("firefox-ogg");
    database.deleteFeedback();

    const result = await createJoinedAudio(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "no-narrated-recording" });
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("ends with no error when the Recording was removed before the run", async () => {
    const database = createFakeDatabase();
    const { storage } = createStorageDouble();
    database.addNarratedFeedback([], { recordingId: null });

    const result = await createJoinedAudio(FEEDBACK_ID, {
      db: database.db,
      storage,
      remux: remuxAudioSegments,
    });

    expect(result).toEqual({ outcome: "no-narrated-recording" });
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("deletes the file it stored when the Feedback is deleted between its writes", async () => {
    const { database, objects, storage, deps } = setUp("firefox-ogg");
    storage.put.mockImplementationOnce(async ({ key, body }) => {
      objects.set(key, body);
      database.deleteFeedback();
    });

    const result = await createJoinedAudio(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "no-narrated-recording" });
    const storedKey = storage.put.mock.calls[0]?.[0].key ?? "";
    expect(objects.has(storedKey)).toBe(false);
    // The rolled-back transaction leaves no Asset for the joined file.
    expect(
      [...database.state.assets.values()].some(
        (asset) => asset.key === storedKey,
      ),
    ).toBe(false);
  });

  it("deletes the file it stored when the Recording is removed between its writes", async () => {
    const { database, objects, storage, deps } = setUp("firefox-ogg");
    storage.put.mockImplementationOnce(async ({ key, body }) => {
      objects.set(key, body);
      const feedback = database.state.feedback.get(FEEDBACK_ID);
      if (feedback) feedback.recordingId = null;
    });

    const result = await createJoinedAudio(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "no-narrated-recording" });
    const storedKey = storage.put.mock.calls[0]?.[0].key ?? "";
    expect(objects.has(storedKey)).toBe(false);
    expect(database.state.feedback.get(FEEDBACK_ID)?.joinedAudioId).toBeNull();
  });
});
