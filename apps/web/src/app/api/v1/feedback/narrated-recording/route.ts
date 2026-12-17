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
 * Checks run in this order: Project key (401), allowed origin (403), Reviewer
 * token (403), the `submit` rate limit (429), the identifier (400, or 200 with
 * the Feedback it already created), the Plan's Feedback capacity (403), the
 * Plan's count of narrated Recordings (403), then the body: 413 above 4 MiB,
 * 400 for a malformed form or a missing part, 422 for invalid data (above five
 * minutes included), and 403 above the Plan's maximum duration.
 *
 * Every Plan refusal answers 403 with `RESOURCE_LIMIT_EXCEEDED`, which the
 * Widget treats as final: "Discard" only, no retry. Two sends that pass the
 * count together may overshoot it by one or two: no lock, no reservation.
 *
 * All or nothing: if storing an object or writing the Feedback fails, what was
 * stored is deleted best-effort and no Feedback exists. An accepted upload
 * writes one usage record with its Feedback, which the paid Plans' monthly
 * count reads; a refused, failed or repeated one writes none. The accepted
 * upload that brings the count to its limit emits the event that tells the
 * owners, on the cloud only.
 */

import {
  isAllowedOrigin,
  readRequestOrigin,
} from "@/app/_domains/project/_helpers/is-allowed-origin";
import { findProjectByPublicId } from "@/app/_domains/project/_services/find-project-by-public-id";
import { findReviewerByToken } from "@/app/_domains/project/_services/find-reviewer-by-token";
import { getFeedbackCapacity } from "@/app/_domains/feedback/_services/get-feedback-capacity";
import { checkRateLimit } from "@/server/rate-limit/check-rate-limit";
import { deleteAssets } from "@/server/storage/delete-assets";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readFormDataWithin } from "../_helpers/read-form-data-within";
import type { CreateNarratedRecordingAssetsOutput } from "../_services/create-narrated-recording-assets";
import { createNarratedRecordingAssets } from "../_services/create-narrated-recording-assets";
import { createNarratedRecordingFeedback } from "../_services/create-narrated-recording-feedback";
import {
  CreateNarratedRecordingFeedbackSchema,
  NARRATED_RECORDING_DURATION_TOLERANCE_MS,
} from "../_services/create-narrated-recording-feedback.schema";
import { findNarratedRecordingFeedback } from "../_services/find-narrated-recording-feedback";
import { getNarratedRecordingCapacity } from "../_services/get-narrated-recording-capacity";

const RecordingIdSchema = z.uuid();

// Below the cloud host's 4.5 MB request body limit, multipart overhead included.
const UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

// POST /api/v1/feedback/narrated-recording — submit a narrated Recording
export async function POST(req: NextRequest) {
  const project = await findProjectByPublicId(req.headers.get("x-api-key"));
  if (!project) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isAllowedOrigin(readRequestOrigin(req.headers), project)) {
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

  // Before the Plan check: a retry of an upload that already succeeded is not
  // a new Feedback, so a full Plan must not refuse it.
  const existing = await findNarratedRecordingFeedback({
    projectId: project.id,
    recordingClientId: recordingId.data,
  });
  if (existing) {
    return NextResponse.json(existing, { status: 200 });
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

  const narratedCapacity = await getNarratedRecordingCapacity(
    project.organizationId,
  );
  if (!narratedCapacity.allowed) {
    return NextResponse.json(
      {
        error: "Narrated recording limit reached for this organization's plan.",
        code: "RESOURCE_LIMIT_EXCEEDED",
        current: narratedCapacity.current,
        limit: narratedCapacity.limit,
      },
      { status: 403 },
    );
  }

  const body = await readFormDataWithin(req, UPLOAD_MAX_BYTES);
  if (!body.ok) {
    return body.reason === "too-large"
      ? NextResponse.json(
          { error: "Upload exceeds the 4 MiB limit" },
          { status: 413 },
        )
      : NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }
  const { formData } = body;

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

  // Within the structural five minutes but above the Plan's, after a downgrade
  // during the Recording: a retry cannot succeed, so the refusal is final.
  if (
    data.durationMs >
    narratedCapacity.maxDurationSeconds * 1000 +
      NARRATED_RECORDING_DURATION_TOLERANCE_MS
  ) {
    return NextResponse.json(
      {
        error:
          "Narrated recording exceeds the maximum duration of this organization's plan.",
        code: "RESOURCE_LIMIT_EXCEEDED",
        limit: narratedCapacity.maxDurationSeconds,
      },
      { status: 403 },
    );
  }

  if (data.audioSegments.length !== audioParts.length) {
    return NextResponse.json(
      { error: "Audio segments do not match the audio parts" },
      { status: 422 },
    );
  }

  let assets: CreateNarratedRecordingAssetsOutput;
  try {
    assets = await createNarratedRecordingAssets({
      projectId: project.id,
      events: Buffer.from(await events.arrayBuffer()),
      audio: await Promise.all(
        data.audioSegments.flatMap((segment, position) => {
          const part = audioParts[position];
          return part
            ? [
                part.arrayBuffer().then((bytes) => ({
                  container: segment.container,
                  body: Buffer.from(bytes),
                })),
              ]
            : [];
        }),
      ),
    });
  } catch (error) {
    console.error("Failed to store a narrated Recording:", error);
    return NextResponse.json(
      { error: "Failed to store the recording" },
      { status: 500 },
    );
  }

  try {
    const feedback = await createNarratedRecordingFeedback({
      projectId: project.id,
      organizationId: project.organizationId,
      reviewerId: reviewer.id,
      reviewerName: reviewer.name,
      recordingClientId: recordingId.data,
      eventsId: assets.eventsId,
      audioSegments: data.audioSegments.map((segment, position) => ({
        ...segment,
        assetId: assets.audioAssetIds[position] ?? "",
      })),
      data,
      reachesCount: narratedCapacity.reachedByOne,
    });
    return NextResponse.json(feedback, { status: 201 });
  } catch (error) {
    // No Feedback was written: nothing it would have pointed at may stay.
    await deleteAssets([assets.eventsId, ...assets.audioAssetIds]).catch(
      (cleanupError: unknown) => {
        console.error("Failed to clean up a narrated Recording:", cleanupError);
      },
    );

    // A concurrent upload with the same identifier won the unique constraint:
    // the loser answers with the winner's Feedback.
    const winner = await findNarratedRecordingFeedback({
      projectId: project.id,
      recordingClientId: recordingId.data,
    }).catch(() => null);
    if (winner) {
      return NextResponse.json(winner, { status: 200 });
    }

    console.error("Failed to create a narrated Recording Feedback:", error);
    return NextResponse.json(
      { error: "Failed to create feedback" },
      { status: 500 },
    );
  }
}
