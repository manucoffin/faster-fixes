import {
  mergeDiagnosticTrail,
  mergeRecordingTimeline,
} from "@/app/_domains/feedback/_helpers/merge-recording-timeline";
import { refreshFeedbackRecordingSteps } from "@/server/recording/refresh-feedback-recording-steps";
import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import {
  readAudioMap,
  readTranscriptSentences,
  readTranscriptState,
  type TranscriptSentence,
} from "@/app/_domains/feedback/_helpers/get-transcript-sentences";
import type { RecordingStep } from "@/app/_domains/feedback/_helpers/read-recording-steps";
import { isTranscriptionEnabled } from "@/server/transcription/config";
import type { DiagnosticTrail } from "@fasterfixes/core";
import { prisma } from "@workspace/db";
import { readDiagnosticTrailLeftOut } from "../_helpers/diagnostic-trail-lines";
import type { RecordingForm } from "../_helpers/recording-stage";
import type { GetRecordingPlaybackInput } from "./get-recording-playback.schema";

/**
 * What the inbox player needs for one Feedback's Recording: its form, its
 * duration, its format version, its bounds on the clock and every entry of the
 * merged timeline, uncapped. The steps come from the agent surface's cache, so
 * the two never disagree. A narrated Recording also gives its transcript's
 * state, its sentences as voice entries when ready, and whether this instance
 * transcribes, and its voice: whether the joined audio file exists, and the
 * audio map that places it on the Recording's clock. The left-out counts are
 * those the Diagnostic Trail carries, per stream, `null` when it carries none.
 * An unreadable file still answers, with the Diagnostic Trail and the
 * sentences.
 */
export async function getRecordingPlayback(
  { feedbackId, userId }: GetRecordingPlaybackInput & { userId: string },
  db: typeof prisma = prisma,
  transcribes: boolean = isTranscriptionEnabled(),
) {
  const feedback = await db.feedback.findUnique({
    where: { id: feedbackId },
    select: {
      id: true,
      selector: true,
      metadata: true,
      diagnosticTrail: true,
      createdAt: true,
      recording: { select: { key: true } },
      recordingDurationMs: true,
      recordingFormatVersion: true,
      recordingForm: true,
      recordingSteps: true,
      recordingStepsVersion: true,
      transcript: { select: { state: true, sentences: true } },
      joinedAudioId: true,
      audioMap: true,
      project: { select: { organizationId: true } },
    },
  });

  if (!feedback) {
    throw new NotFoundError("Feedback not found.");
  }

  const membership = await db.member.findFirst({
    where: { organizationId: feedback.project.organizationId, userId },
    select: { id: true },
  });

  if (!membership) {
    throw new ForbiddenError("Access denied.");
  }

  const recording = await refreshFeedbackRecordingSteps(feedback, db);
  const formatVersion = feedback.recordingFormatVersion;
  if (!recording || formatVersion === null) {
    throw new NotFoundError("Recording not found.");
  }

  const diagnosticTrail = feedback.diagnosticTrail as DiagnosticTrail | null;
  const form: RecordingForm =
    feedback.recordingForm === "narrated" ? "narrated" : "automatic";
  const transcript =
    form === "narrated" && feedback.transcript
      ? { state: readTranscriptState(feedback.transcript.state) }
      : null;
  // The sentences are returned as voice entries only, not in a second shape.
  const sentences =
    transcript?.state === "ready"
      ? readTranscriptSentences(feedback.transcript?.sentences)
      : [];
  const audioMap =
    form === "narrated" ? (readAudioMap(feedback.audioMap) ?? []) : [];
  // Without its map the joined file cannot be played in step, so it counts
  // as missing.
  const voice =
    form === "narrated"
      ? {
          isJoined: feedback.joinedAudioId !== null && audioMap.length > 0,
          audioMap,
        }
      : null;
  const { steps, ...playback } = recording;
  return {
    ...playback,
    form,
    // The browser checks it before playing the file (#413).
    formatVersion,
    transcript,
    transcribes,
    voice,
    leftOut: readDiagnosticTrailLeftOut(diagnosticTrail),
    entries: playbackEntries({
      form,
      steps,
      diagnosticTrail,
      sentences,
      endedAt: playback.endedAt,
      createdAt: feedback.createdAt,
    }),
  };
}

function playbackEntries({
  form,
  steps,
  diagnosticTrail,
  sentences,
  endedAt,
  createdAt,
}: {
  form: RecordingForm;
  steps: readonly RecordingStep[];
  diagnosticTrail: DiagnosticTrail | null;
  sentences: readonly TranscriptSentence[];
  /** Null when the file cannot be read. */
  endedAt: number | null;
  createdAt: Date;
}) {
  // Without the file there is no clock to time the entries on: they are timed
  // from the Feedback's creation.
  if (endedAt === null) {
    return mergeDiagnosticTrail(
      diagnosticTrail,
      createdAt.getTime(),
      sentences,
    );
  }
  if (form === "narrated") {
    return mergeRecordingTimeline({
      form,
      steps,
      diagnosticTrail,
      endedAt,
      sentences,
    }).entries;
  }
  return mergeRecordingTimeline({ steps, diagnosticTrail }).entries;
}

export type GetRecordingPlaybackOutput = Awaited<
  ReturnType<typeof getRecordingPlayback>
>;
