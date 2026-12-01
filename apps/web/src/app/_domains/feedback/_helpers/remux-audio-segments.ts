import {
  ALL_FORMATS,
  BufferSource,
  BufferTarget,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  Input,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  type AudioCodec,
} from "mediabunny";

/** One audio segment of a narrated Recording, as the browser wrote it. */
export type AudioSegmentFile = {
  bytes: Uint8Array;
  /** Epoch milliseconds, on the Recording's wall clock. */
  startedAt: number;
};

/** Where one joined part sits in the file and on the Recording's clock. */
export type AudioMapPart = {
  offsetMs: number;
  /** Epoch milliseconds, on the Recording's wall clock. */
  startedAt: number;
  durationMs: number;
};

export type RemuxedAudio = {
  bytes: Uint8Array;
  contentType: string;
  durationMs: number;
  audioMap: AudioMapPart[];
};

/**
 * The segments cannot be joined as they are: a file the library cannot read,
 * no audio track, or a codec that changes between segments. Final: a retry
 * reads the same bytes, unlike a storage error.
 */
export class UnreadableAudioError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "UnreadableAudioError";
  }
}

type JoinedOutput = {
  output: Output<WebMOutputFormat | Mp4OutputFormat, BufferTarget>;
  source: EncodedAudioPacketSource;
  codec: AudioCodec;
};

// Opus stays Opus in WebM, whether recorded in WebM or Ogg; AAC stays AAC in
// MP4. Nothing is re-encoded.
async function startOutput(codec: AudioCodec): Promise<JoinedOutput> {
  if (codec !== "opus" && codec !== "aac") {
    throw new UnreadableAudioError(`Unsupported audio codec: ${codec}.`);
  }
  const output = new Output({
    format:
      codec === "aac"
        ? new Mp4OutputFormat({ fastStart: "in-memory" })
        : new WebMOutputFormat(),
    target: new BufferTarget(),
  });
  const source = new EncodedAudioPacketSource(codec);
  output.addAudioTrack(source);
  await output.start();
  return { output, source, codec };
}

type SegmentInput = {
  segment: AudioSegmentFile;
  number: number;
  /** Where the segment starts in the joined file, in seconds. */
  offsetSeconds: number;
};

/**
 * Appends one segment's packets to the joined file, starting the file with
 * the first segment's codec, and returns the joined file and the segment's
 * duration in seconds.
 */
async function appendSegment(
  joined: JoinedOutput | null,
  { segment, number, offsetSeconds }: SegmentInput,
) {
  using input = new Input({
    formats: ALL_FORMATS,
    source: new BufferSource(segment.bytes),
  });
  const track = await input.getPrimaryAudioTrack();
  if (!track) throw new UnreadableAudioError(`Segment ${number} has no audio.`);
  const codec = await track.getCodec();
  const decoderConfig = await track.getDecoderConfig();
  if (!codec || !decoderConfig) {
    throw new UnreadableAudioError(`Segment ${number} has an unknown codec.`);
  }
  const output = joined ?? (await startOutput(codec));
  if (codec !== output.codec) {
    throw new UnreadableAudioError(
      `Segment ${number} changes the codec from ${output.codec} to ${codec}.`,
    );
  }

  const firstTimestamp = await track.getFirstTimestamp();
  let endSeconds = firstTimestamp;
  let lastDuration = 0;
  let packetCount = 0;
  for await (const packet of new EncodedPacketSink(track).packets()) {
    // Chromium's last block carries no duration: without one the next
    // segment's first packet would land on the same instant.
    const duration = packet.duration > 0 ? packet.duration : lastDuration;
    lastDuration = duration;
    await output.source.add(
      packet.clone({
        timestamp: offsetSeconds + packet.timestamp - firstTimestamp,
        duration,
      }),
      joined === null && packetCount === 0 ? { decoderConfig } : undefined,
    );
    endSeconds = Math.max(endSeconds, packet.timestamp + duration);
    packetCount += 1;
  }
  if (packetCount === 0) {
    throw new UnreadableAudioError(`Segment ${number} has no audio packet.`);
  }
  return { joined: output, seconds: endSeconds - firstTimestamp };
}

/**
 * Joins a narrated Recording's audio segments, in their order, into one file
 * with its duration set, end to end: a page-load gap is not filled, so the
 * file is shorter than the Recording when it crossed one. The audio map keeps
 * the file's clock and the Recording's in step. One segment takes the same
 * path, since Chromium's file has no duration until it is rewritten.
 */
export async function remuxAudioSegments(
  segments: AudioSegmentFile[],
): Promise<RemuxedAudio> {
  let joined: JoinedOutput | null = null;
  const audioMap: AudioMapPart[] = [];
  let offsetSeconds = 0;

  try {
    for (const [index, segment] of segments.entries()) {
      const appended = await appendSegment(joined, {
        segment,
        number: index + 1,
        offsetSeconds,
      });
      joined = appended.joined;
      audioMap.push({
        offsetMs: Math.round(offsetSeconds * 1000),
        startedAt: segment.startedAt,
        durationMs: Math.round(appended.seconds * 1000),
      });
      offsetSeconds += appended.seconds;
    }

    if (!joined) throw new UnreadableAudioError("No audio segment to join.");
    joined.source.close();
    await joined.output.finalize();
    const buffer = joined.output.target.buffer;
    if (!buffer) throw new UnreadableAudioError("The joined file is empty.");

    return {
      bytes: new Uint8Array(buffer),
      contentType: await joined.output.getMimeType(),
      durationMs: Math.round(offsetSeconds * 1000),
      audioMap,
    };
  } catch (error) {
    if (joined && joined.output.state !== "finalized") {
      await joined.output.cancel();
    }
    if (error instanceof UnreadableAudioError) throw error;
    throw new UnreadableAudioError("An audio segment cannot be read.", {
      cause: error,
    });
  }
}
