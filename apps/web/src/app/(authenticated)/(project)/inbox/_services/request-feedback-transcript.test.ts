import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { describe, expect, it, vi } from "vitest";
import {
  requestFeedbackTranscript,
  type RequestFeedbackTranscriptDeps,
} from "./request-feedback-transcript";

type FakeDb = NonNullable<RequestFeedbackTranscriptDeps["db"]>;

type FakeTranscript = {
  state: string;
  language: string | null;
  sentences: unknown;
  firstSentence: string;
  settledAt: Date | null;
};

type FakeFeedback = {
  recordingId: string | null;
  recordingForm: string | null;
  joinedAudioId: string | null;
  audioSegmentCount: number;
  organizationId: string;
};

const narrated: FakeFeedback = {
  recordingId: "events_1",
  recordingForm: "narrated",
  joinedAudioId: "audio_1",
  audioSegmentCount: 0,
  organizationId: "org_1",
};

const unavailable: FakeTranscript = {
  state: "unavailable",
  language: null,
  sentences: [],
  firstSentence: "",
  settledAt: new Date("2026-11-30T10:00:00Z"),
};

// Holds the transcript row and applies the conditional writes the service
// makes, so a test asserts the row it ends up with.
function fakeDb({
  feedback,
  transcript = null,
  member = true,
}: {
  feedback: FakeFeedback | null;
  transcript?: FakeTranscript | null;
  member?: boolean;
}) {
  const rows = { transcript };
  const db = {
    feedback: {
      findUnique: vi.fn(async () =>
        feedback
          ? {
              recordingId: feedback.recordingId,
              recordingForm: feedback.recordingForm,
              joinedAudioId: feedback.joinedAudioId,
              project: { organizationId: feedback.organizationId },
              transcript: rows.transcript
                ? { state: rows.transcript.state }
                : null,
              _count: { audioSegments: feedback.audioSegmentCount },
            }
          : null,
      ),
    },
    member: {
      findFirst: vi.fn(async () => (member ? { id: "member_1" } : null)),
    },
    feedbackTranscript: {
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { state: string };
          data: FakeTranscript;
        }) => {
          if (rows.transcript?.state !== where.state) return { count: 0 };
          rows.transcript = { ...rows.transcript, ...data };
          return { count: 1 };
        },
      ),
      createMany: vi.fn(async ({ data }: { data: FakeTranscript[] }) => {
        if (rows.transcript) return { count: 0 };
        rows.transcript = { ...data[0]! };
        return { count: 1 };
      }),
    },
  };
  return { db: db as unknown as FakeDb, rows, calls: db };
}

const input = { feedbackId: "feedback_1", userId: "user_1" };

function run(
  db: FakeDb,
  { transcribes = true }: { transcribes?: boolean } = {},
) {
  const sendEvent = vi.fn(async () => {});
  const result = requestFeedbackTranscript(input, {
    db,
    transcribes,
    sendEvent,
  });
  return { result, sendEvent };
}

describe("requestFeedbackTranscript", () => {
  it("writes an unavailable transcript pending and starts the job", async () => {
    const { db, rows } = fakeDb({
      feedback: narrated,
      transcript: unavailable,
    });

    const { result, sendEvent } = run(db);

    await expect(result).resolves.toEqual({ id: "feedback_1" });
    expect(rows.transcript).toEqual({
      state: "pending",
      language: null,
      sentences: [],
      firstSentence: "",
      settledAt: null,
    });
    expect(sendEvent).toHaveBeenCalledExactlyOnceWith("feedback_1");
  });

  it("creates a pending transcript for a narrated Recording that has none, and starts the job", async () => {
    const { db, rows } = fakeDb({ feedback: narrated });

    const { result, sendEvent } = run(db);

    await expect(result).resolves.toEqual({ id: "feedback_1" });
    expect(rows.transcript?.state).toBe("pending");
    expect(sendEvent).toHaveBeenCalledExactlyOnceWith("feedback_1");
  });

  it("is allowed on a Recording whose audio was never joined, its segments still stored", async () => {
    const { db, rows } = fakeDb({
      feedback: { ...narrated, joinedAudioId: null, audioSegmentCount: 3 },
      transcript: unavailable,
    });

    const { result, sendEvent } = run(db);

    await expect(result).resolves.toEqual({ id: "feedback_1" });
    expect(rows.transcript?.state).toBe("pending");
    expect(sendEvent).toHaveBeenCalledOnce();
  });

  type Refusal = {
    name: string;
    feedback: FakeFeedback | null;
    transcript?: FakeTranscript | null;
    member?: boolean;
    transcribes?: boolean;
    error: Error;
  };

  const refusals: Refusal[] = [
    {
      name: "an unknown Feedback",
      feedback: null,
      error: new NotFoundError("Feedback not found."),
    },
    {
      name: "a caller who is not a Member of the Organization",
      feedback: narrated,
      transcript: unavailable,
      member: false,
      error: new ForbiddenError("Access denied."),
    },
    {
      name: "a Member of another Organization, whatever the transcript",
      feedback: { ...narrated, organizationId: "org_2" },
      transcript: { ...unavailable, state: "ready" },
      member: false,
      transcribes: false,
      error: new ForbiddenError("Access denied."),
    },
    {
      name: "a Feedback that never had a narrated Recording",
      feedback: { ...narrated, recordingForm: "automatic" },
      error: new NotFoundError("Narrated recording not found."),
    },
    {
      name: "a Feedback with no Recording",
      feedback: {
        ...narrated,
        recordingId: null,
        recordingForm: null,
        joinedAudioId: null,
      },
      error: new NotFoundError("Narrated recording not found."),
    },
    {
      name: "a narrated Recording the team removed",
      feedback: { ...narrated, recordingId: null },
      transcript: unavailable,
      error: new NotFoundError("Narrated recording not found."),
    },
    {
      name: "a narrated Recording with no audio left",
      feedback: { ...narrated, joinedAudioId: null, audioSegmentCount: 0 },
      error: new NotFoundError("Narrated recording not found."),
    },
    {
      name: "an instance that does not transcribe",
      feedback: narrated,
      transcribes: false,
      error: new PreconditionFailedError(
        "Transcription is not configured on this instance.",
      ),
    },
    {
      name: "a pending transcript",
      feedback: narrated,
      transcript: { ...unavailable, state: "pending", settledAt: null },
      error: new ConflictError("The transcript is already being prepared."),
    },
    {
      name: "a ready transcript",
      feedback: narrated,
      transcript: { ...unavailable, state: "ready" },
      error: new ConflictError("The transcript is already available."),
    },
    {
      name: "an empty transcript",
      feedback: narrated,
      transcript: { ...unavailable, state: "empty" },
      error: new ConflictError("The transcript is already available."),
    },
  ];

  it.each(refusals)(
    "refuses $name and writes nothing",
    async ({ feedback, transcript, member, transcribes, error }) => {
      const { db, rows, calls } = fakeDb({ feedback, transcript, member });
      const before = rows.transcript;

      const { result, sendEvent } = run(db, { transcribes });

      await expect(result).rejects.toThrow(error);
      await expect(result).rejects.toBeInstanceOf(error.constructor);
      expect(rows.transcript).toBe(before);
      expect(calls.feedbackTranscript.updateMany).not.toHaveBeenCalled();
      expect(calls.feedbackTranscript.createMany).not.toHaveBeenCalled();
      expect(sendEvent).not.toHaveBeenCalled();
    },
  );

  it("starts no second job when another try wrote pending since the read", async () => {
    const { db, calls } = fakeDb({
      feedback: narrated,
      transcript: unavailable,
    });
    // The conditional write finds the transcript no longer unavailable.
    calls.feedbackTranscript.updateMany.mockResolvedValueOnce({ count: 0 });

    const { result, sendEvent } = run(db);

    await expect(result).rejects.toThrow(
      new ConflictError("The transcript is already being prepared."),
    );
    expect(sendEvent).not.toHaveBeenCalled();
  });
});
