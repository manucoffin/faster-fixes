import type { NarratedRecordingData } from "@fasterfixes/core";
import { expect } from "@playwright/test";
import { gunzipSync } from "node:zlib";

type UploadRequest = {
  headers: Record<string, string>;
  body: Buffer | null;
};

// The fields of an rrweb event every test reads; the rest is searched as JSON.
type RecordedEvent = { type: number; timestamp: number };

export type UploadedRecording = {
  events: RecordedEvent[];
  /** The events as JSON, to search for text that must or must not be there. */
  json: string;
  durationMs: number;
  formatVersion: string;
};

export const RECORDING_PATH = /^\/api\/v1\/feedback\/[^/]+\/recording$/;

export const NARRATED_RECORDING_PATH = "/api/v1/feedback/narrated-recording";

type MultipartPart = {
  name: string;
  filename: string | undefined;
  contentType: string | undefined;
  body: Buffer;
};

// Each part of the multipart body, in order, as raw bytes.
function readPartList({ headers, body }: UploadRequest) {
  const boundary = /boundary=([^;]+)/.exec(headers["content-type"] ?? "")?.[1];
  if (!boundary || !body) throw new Error("Not a multipart upload");
  const parts: MultipartPart[] = [];
  const delimiter = Buffer.from(`--${boundary}`, "latin1");
  let start = body.indexOf(delimiter);
  while (start !== -1) {
    const headersStart = start + delimiter.length + 2;
    const next = body.indexOf(delimiter, headersStart);
    if (next === -1) break;
    const headersEnd = body.indexOf("\r\n\r\n", headersStart, "latin1");
    const partHeaders = body
      .subarray(headersStart, headersEnd)
      .toString("latin1");
    const name = /name="([^"]+)"/.exec(partHeaders)?.[1];
    const filename = /filename="([^"]+)"/.exec(partHeaders)?.[1];
    const contentType = /content-type:\s*([^\r\n]+)/i.exec(partHeaders)?.[1];
    // The part's content runs to the CRLF before the next delimiter.
    if (name) {
      parts.push({
        name,
        filename,
        contentType,
        body: body.subarray(headersEnd + 4, next - 2),
      });
    }
    start = next;
  }
  return parts;
}

// Each part of the multipart body, by field name, as raw bytes.
function readParts(request: UploadRequest) {
  return new Map(
    readPartList(request).map(({ name, body }) => [name, body] as const),
  );
}

/** Decompresses the Recording file of an upload and reads its fields. */
export function readUploadedRecording(
  request: UploadRequest,
): UploadedRecording {
  const parts = readParts(request);
  const file = parts.get("recording");
  if (!file) throw new Error("No recording part in the upload");
  const json = gunzipSync(file).toString();
  return {
    events: JSON.parse(json) as RecordedEvent[],
    json,
    durationMs: Number(parts.get("durationMs")?.toString()),
    formatVersion: parts.get("formatVersion")?.toString() ?? "",
  };
}

/** Waits for the Recording upload, which must be the only one, and reads it. */
export async function waitForUploadedRecording(api: {
  requestsTo: (method: string, path: RegExp) => UploadRequest[];
}) {
  await expect
    .poll(() => api.requestsTo("PUT", RECORDING_PATH))
    .toHaveLength(1);
  const [upload] = api.requestsTo("PUT", RECORDING_PATH);
  if (!upload) throw new Error("No Recording upload");
  return readUploadedRecording(upload);
}

export type UploadedNarratedRecording = {
  /** The identifier the Widget generated at the start, from the query. */
  recordingId: string;
  data: NarratedRecordingData;
  events: RecordedEvent[];
  /** The events as JSON, to search for text that must or must not be there. */
  json: string;
  /** The audio parts in request order, as the browser recorded them. */
  audio: { contentType: string | undefined; bytes: Buffer }[];
};

/** Reads a narrated Recording upload: its data, gunzipped events and audio parts. */
export function readUploadedNarratedRecording(
  request: UploadRequest & { url: string },
): UploadedNarratedRecording {
  const parts = readPartList(request);
  const data = parts.find(({ name }) => name === "data");
  const events = parts.find(({ name }) => name === "events");
  if (!data || !events) throw new Error("No data or events part in the upload");
  const json = gunzipSync(events.body).toString();
  return {
    recordingId: new URL(request.url).searchParams.get("recordingId") ?? "",
    data: JSON.parse(data.body.toString()) as NarratedRecordingData,
    events: JSON.parse(json) as RecordedEvent[],
    json,
    audio: parts
      .filter(({ name }) => name === "audio")
      .map(({ contentType, body }) => ({ contentType, bytes: body })),
  };
}

/** Reads an Attachment upload: the file's name, its declared type and its size. */
export function readUploadedAttachment(request: UploadRequest) {
  const file = readPartList(request).find(({ name }) => name === "file");
  if (!file?.filename) throw new Error("No file part in the upload");
  return {
    filename: file.filename,
    contentType: file.contentType ?? "",
    size: file.body.length,
  };
}
