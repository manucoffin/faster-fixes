/**
 * The widget API's HTTP boundary for a narrated Recording (ADR-0029): one
 * multipart request creates the Feedback with its events and audio segments,
 * or nothing at all.
 *
 * Wire format:
 * - `?recordingId=<uuid>`: the identifier the Widget generated when the
 *   Recording started. A query parameter rather than a header, so the server
 *   reads it before the body and the CORS allow-list stays as it is.
 * - `data`: the Feedback data as JSON (`CreateNarratedRecordingFeedbackSchema`).
 * - `events`: the gzipped events file.
 * - `audio`: one part per audio segment, in the order of `data.audioSegments`.
 *
 * Checks run in the order of Feedback creation: Project key (401), allowed
 * origin (403), Reviewer token (403), the `submit` rate limit (429), then the
 * Plan's Feedback capacity before the body is read.
 */

import { isAllowedOrigin } from "@/app/_domains/project/_helpers/is-allowed-origin";
import { findProjectByPublicId } from "@/app/_domains/project/_services/find-project-by-public-id";
import { findReviewerByToken } from "@/app/_domains/project/_services/find-reviewer-by-token";
import { getFeedbackCapacity } from "@/app/_domains/feedback/_services/get-feedback-capacity";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createFeedbackAudioSegment } from "../_services/create-feedback-audio-segment";
import { createFeedbackRecording } from "../_services/create-feedback-recording";
import { createNarratedRecordingFeedback } from "../_services/create-narrated-recording-feedback";
import { CreateNarratedRecordingFeedbackSchema } from "../_services/create-narrated-recording-feedback.schema";

const RecordingIdSchema = z.uuid();

// POST /api/v1/feedback/narrated-recording — submit a narrated Recording
export async function POST(req: NextRequest) {
  const project = await findProjectByPublicId(req.headers.get("x-api-key"));
  if (!project) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isAllowedOrigin(req.headers, project.domain)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const reviewerToken = req.headers.get("x-reviewer-token");
  const reviewer = await findReviewerByToken(reviewerToken, project.id);
  if (!reviewer) {
    return NextResponse.json(
      { error: "Invalid reviewer token" },
      { status: 403 },
    );
  }

  const { allowed } = await checkRateLimit(project.id, "submit");
  if (!allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429 },
    );
  }

  const recordingId = RecordingIdSchema.safeParse(
    req.nextUrl.searchParams.get("recordingId"),
  );
  if (!recordingId.success) {
    return NextResponse.json(
      { error: "Missing or invalid recordingId" },
      { status: 400 },
    );
  }

  const capacity = await getFeedbackCapacity(project.organizationId);
  if (!capacity.allowed) {
    return NextResponse.json(
      {
        error: "Feedback limit reached for this organization's plan.",
        code: "RESOURCE_LIMIT_EXCEEDED",
        current: capacity.current,
        limit: capacity.limit,
      },
      { status: 403 },
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const rawData = formData.get("data");
  const events = formData.get("events");
  const audioEntries = formData.getAll("audio");
  const audioParts = audioEntries.filter((part) => part instanceof File);
  if (
    typeof rawData !== "string" ||
    !(events instanceof File) ||
    audioParts.length !== audioEntries.length
  ) {
    return NextResponse.json({ error: "Missing part" }, { status: 400 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawData);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON in data field" },
      { status: 400 },
    );
  }

  const parsed = CreateNarratedRecordingFeedbackSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: z.flattenError(parsed.error) },
      { status: 422 },
    );
  }
  const data = parsed.data;

  if (data.audioSegments.length !== audioParts.length) {
    return NextResponse.json(
      { error: "Audio segments do not match the audio parts" },
      { status: 422 },
    );
  }

  // Stored as sent: nothing is decompressed or decoded on the way in.
  const eventsId = await createFeedbackRecording({
    projectId: project.id,
    body: Buffer.from(await events.arrayBuffer()),
  });
  const parts = data.audioSegments.flatMap((segment, position) => {
    const part = audioParts[position];
    return part ? [{ segment, part }] : [];
  });
  const audioSegments = await Promise.all(
    parts.map(async ({ segment, part }) => ({
      ...segment,
      assetId: await createFeedbackAudioSegment({
        projectId: project.id,
        container: segment.container,
        body: Buffer.from(await part.arrayBuffer()),
      }),
    })),
  );

  const feedback = await createNarratedRecordingFeedback({
    projectId: project.id,
    reviewerId: reviewer.id,
    recordingClientId: recordingId.data,
    eventsId,
    audioSegments,
    data,
  });

  return NextResponse.json(feedback, { status: 201 });
}
