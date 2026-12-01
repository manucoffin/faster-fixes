import { readFileSync } from "node:fs";
import path from "node:path";

import {
  ALL_FORMATS,
  BufferSource,
  EncodedPacketSink,
  Input,
  MP4,
  WEBM,
} from "mediabunny";
import { describe, expect, it } from "vitest";

import {
  remuxAudioSegments,
  UnreadableAudioError,
  type AudioSegmentFile,
} from "./remux-audio-segments";

// Recorded by hand for #566: two segments per browser, one full page load
// between them.
const FIXTURES = path.join(
  import.meta.dirname,
  "remux-audio-segments.fixtures",
);

type FixtureManifest = {
  segments: { file: string; startedAt: number }[];
  remuxedSeconds: number;
};

function readFixture(name: string) {
  const directory = path.join(FIXTURES, name);
  const manifest = JSON.parse(
    readFileSync(path.join(directory, "segments.json"), "utf8"),
  ) as FixtureManifest;
  const segments: AudioSegmentFile[] = manifest.segments.map((segment) => ({
    bytes: new Uint8Array(readFileSync(path.join(directory, segment.file))),
    startedAt: segment.startedAt,
  }));
  return { manifest, segments };
}

// The duration of one file on its own, as the library reads it back.
async function readDurationMs(bytes: Uint8Array) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BufferSource(bytes),
  });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new Error("No audio track.");
  const first = await track.getFirstTimestamp();
  let end = first;
  let lastDuration = 0;
  for await (const packet of new EncodedPacketSink(track).packets()) {
    lastDuration = packet.duration > 0 ? packet.duration : lastDuration;
    end = Math.max(end, packet.timestamp + lastDuration);
  }
  input.dispose();
  return (end - first) * 1000;
}

async function readBack(bytes: Uint8Array) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BufferSource(bytes),
  });
  const format = await input.getFormat();
  const track = await input.getPrimaryAudioTrack();
  // The duration the file declares, not one computed from its packets: a
  // player reads it before playing.
  const durationSeconds = await input.getDurationFromMetadata();
  const timestamps: number[] = [];
  if (track) {
    for await (const packet of new EncodedPacketSink(track).packets()) {
      timestamps.push(packet.timestamp);
    }
  }
  const codec = await track?.getCodec();
  input.dispose();
  return { format, codec, durationSeconds, timestamps };
}

const CASES = [
  {
    fixture: "chromium-webm",
    format: WEBM,
    codec: "opus",
    contentType: /^audio\/webm/,
  },
  {
    fixture: "firefox-ogg",
    format: WEBM,
    codec: "opus",
    contentType: /^audio\/webm/,
  },
  {
    fixture: "safari-mp4",
    format: MP4,
    codec: "aac",
    contentType: /^audio\/mp4/,
  },
] as const;

describe("remuxAudioSegments", () => {
  describe.each(CASES)(
    "$fixture",
    ({ fixture, format, codec, contentType }) => {
      it("gives one file in the expected container and codec, read back by the library", async () => {
        const { segments } = readFixture(fixture);

        const remuxed = await remuxAudioSegments(segments);
        const read = await readBack(remuxed.bytes);

        expect(read.format).toBe(format);
        expect(read.codec).toBe(codec);
        expect(remuxed.contentType).toMatch(contentType);
      });

      it("carries a duration equal to the sum of its parts", async () => {
        const { manifest, segments } = readFixture(fixture);
        const partsMs = await Promise.all(
          segments.map((segment) => readDurationMs(segment.bytes)),
        );
        const sumMs = partsMs.reduce((total, part) => total + part, 0);

        const remuxed = await remuxAudioSegments(segments);
        const read = await readBack(remuxed.bytes);

        expect(remuxed.durationMs).toBeCloseTo(sumMs, -1);
        // The manifest's figure for Chromium misses the 60 ms of each segment's
        // last packet, which carries no duration in the file.
        expect(
          Math.abs(remuxed.durationMs / 1000 - manifest.remuxedSeconds),
        ).toBeLessThan(0.2);
        expect(read.durationSeconds).not.toBeNull();
        expect(read.durationSeconds! * 1000).toBeCloseTo(
          remuxed.durationMs,
          -2,
        );
      });

      it("maps each part to its offset in the file and its start on the Recording's clock", async () => {
        const { segments } = readFixture(fixture);
        const firstMs = await readDurationMs(segments[0]!.bytes);

        const { audioMap, durationMs } = await remuxAudioSegments(segments);

        expect(audioMap).toHaveLength(2);
        expect(audioMap[0]).toMatchObject({
          offsetMs: 0,
          startedAt: segments[0]!.startedAt,
        });
        expect(audioMap[0]!.durationMs).toBeCloseTo(firstMs, -1);
        expect(audioMap[1]).toMatchObject({
          offsetMs: audioMap[0]!.durationMs,
          startedAt: segments[1]!.startedAt,
        });
        expect(audioMap[1]!.offsetMs + audioMap[1]!.durationMs).toBe(
          durationMs,
        );
        // The page-load gap: the second part starts on the Recording's clock
        // after the first one ended.
        expect(audioMap[1]!.startedAt).toBeGreaterThan(
          audioMap[0]!.startedAt + audioMap[0]!.durationMs,
        );
      });

      it("keeps the packet timestamps strictly increasing across the seam", async () => {
        const { segments } = readFixture(fixture);

        const remuxed = await remuxAudioSegments(segments);
        const { timestamps } = await readBack(remuxed.bytes);

        for (let index = 1; index < timestamps.length; index += 1) {
          expect(timestamps[index]).toBeGreaterThan(timestamps[index - 1]!);
        }
      });

      it("sets the duration of a single segment", async () => {
        const { segments } = readFixture(fixture);
        const expectedMs = await readDurationMs(segments[0]!.bytes);

        const remuxed = await remuxAudioSegments([segments[0]!]);
        const read = await readBack(remuxed.bytes);

        expect(remuxed.audioMap).toEqual([
          {
            offsetMs: 0,
            startedAt: segments[0]!.startedAt,
            durationMs: remuxed.durationMs,
          },
        ]);
        expect(remuxed.durationMs).toBeCloseTo(expectedMs, -1);
        expect(read.durationSeconds).not.toBeNull();
        expect(read.durationSeconds! * 1000).toBeCloseTo(
          remuxed.durationMs,
          -2,
        );
      });
    },
  );

  it("refuses a truncated file with the unreadable failure", async () => {
    const { segments } = readFixture("safari-mp4");
    const truncated = {
      ...segments[0]!,
      bytes: segments[0]!.bytes.slice(0, 200),
    };

    await expect(
      remuxAudioSegments([truncated, segments[1]!]),
    ).rejects.toBeInstanceOf(UnreadableAudioError);
  });

  it("refuses bytes that are no audio file with the unreadable failure", async () => {
    await expect(
      remuxAudioSegments([
        { bytes: new TextEncoder().encode("not audio"), startedAt: 0 },
      ]),
    ).rejects.toBeInstanceOf(UnreadableAudioError);
  });

  it("refuses segments whose codec changes with the unreadable failure", async () => {
    const opus = readFixture("chromium-webm").segments[0]!;
    const aac = readFixture("safari-mp4").segments[1]!;

    await expect(remuxAudioSegments([opus, aac])).rejects.toBeInstanceOf(
      UnreadableAudioError,
    );
  });

  it("refuses an empty list of segments", async () => {
    await expect(remuxAudioSegments([])).rejects.toBeInstanceOf(
      UnreadableAudioError,
    );
  });
});
