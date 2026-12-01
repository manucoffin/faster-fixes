import type { prisma } from "@workspace/db";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  Transcriber,
  TranscriptionResult,
} from "@/server/transcription/transcriber";

import {
  TRANSCRIPTION_ATTEMPTS,
  TRANSCRIPTION_RETRY_DELAYS,
  updateTranscript,
  type UpdateTranscriptDeps,
} from "./update-transcript";

const FEEDBACK_ID = "feedback_narrated_1";
const JOINED_KEY = "feedback-audio/project_1/joined.webm";
const T0 = 1_760_000_000_000;
const NOW = new Date("2026-12-01T12:00:00Z");

type FeedbackRow = {
  recordingForm: string | null;
  joinedAudioKey: string | null;
  joinedAudioContentType: string | null;
  audioMap: unknown;
  languageHint: unknown;
};
type TranscriptRow = {
  state: string;
  language: string | null;
  sentences: unknown;
  firstSentence: string;
  settledAt: Date | null;
};

function createFakeDatabase() {
  const feedback = new Map<string, FeedbackRow>();
  const transcripts = new Map<string, TranscriptRow>();

  const client = {
    feedback: {
      findUnique: async ({ where }: { where: { id: string } }) => {
        const row = feedback.get(where.id);
        if (!row) return null;
        const transcript = transcripts.get(where.id);
        return {
          recordingForm: row.recordingForm,
          joinedAudioContentType: row.joinedAudioContentType,
          audioMap: row.audioMap,
          languageHint: row.languageHint,
          joinedAudio: row.joinedAudioKey ? { key: row.joinedAudioKey } : null,
          transcript: transcript ? { state: transcript.state } : null,
        };
      },
    },
    feedbackTranscript: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { feedbackId: string; state: string };
        data: Partial<TranscriptRow>;
      }) => {
        const row = transcripts.get(where.feedbackId);
        if (!row || row.state !== where.state) return { count: 0 };
        Object.assign(row, data);
        return { count: 1 };
      },
    },
  };

  return {
    db: client as unknown as typeof prisma,
    feedback,
    transcripts,
    addNarratedFeedback(
      overrides: Partial<FeedbackRow> = {},
      { transcript = true }: { transcript?: boolean } = {},
    ) {
      feedback.set(FEEDBACK_ID, {
        recordingForm: "narrated",
        joinedAudioKey: JOINED_KEY,
        joinedAudioContentType: "audio/webm",
        // 4 s of voice, a 10 s page-load gap, then 3 s of voice.
        audioMap: [
          { offsetMs: 0, startedAt: T0, durationMs: 4000 },
          { offsetMs: 4000, startedAt: T0 + 14_000, durationMs: 3000 },
        ],
        languageHint: { languages: ["fr-FR", "en"], documentLang: "fr" },
        ...overrides,
      });
      if (transcript) {
        transcripts.set(FEEDBACK_ID, {
          state: "pending",
          language: null,
          sentences: [],
          firstSentence: "",
          settledAt: null,
        });
      }
    },
    deleteFeedback() {
      feedback.delete(FEEDBACK_ID);
      transcripts.delete(FEEDBACK_ID);
    },
  };
}

function createFakeTranscriber(result: TranscriptionResult) {
  return {
    transcribe: vi.fn<Transcriber["transcribe"]>(async () => result),
  } satisfies Transcriber;
}

const AUDIO = Buffer.from("joined audio bytes");

function setUp(result: TranscriptionResult) {
  const database = createFakeDatabase();
  database.addNarratedFeedback();
  const transcriber = createFakeTranscriber(result);
  const getAudio = vi.fn(async (key: string) =>
    key === JOINED_KEY ? AUDIO : null,
  );
  const deps: UpdateTranscriptDeps = {
    db: database.db,
    getAudio,
    transcriber,
    now: () => NOW,
  };
  return { database, transcriber, getAudio, deps };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("updateTranscript", () => {
  it("stores a ready transcript from the joined file", async () => {
    const { database, transcriber, deps } = setUp({
      ok: true,
      language: "fr",
      sentences: [
        {
          text: " Le bouton ne marche pas. Vraiment. ",
          startMs: 200,
          endMs: 2600,
        },
        { text: "Ensuite.", startMs: 2700, endMs: 3500 },
      ],
    });

    const result = await updateTranscript(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "ready" });
    expect(transcriber.transcribe).toHaveBeenCalledOnce();
    expect(transcriber.transcribe).toHaveBeenCalledWith({
      audio: AUDIO,
      contentType: "audio/webm",
      languageHint: "fr",
    });
    expect(database.transcripts.get(FEEDBACK_ID)).toEqual({
      state: "ready",
      language: "fr",
      sentences: [
        {
          text: "Le bouton ne marche pas. Vraiment.",
          startedAt: T0 + 200,
          endedAt: T0 + 2600,
        },
        { text: "Ensuite.", startedAt: T0 + 2700, endedAt: T0 + 3500 },
      ],
      firstSentence: "Le bouton ne marche pas.",
      settledAt: NOW,
    });
  });

  it("puts the sentences on the Recording's clock across a page-load gap", async () => {
    const { database, deps } = setUp({
      ok: true,
      language: "en",
      sentences: [
        { text: "Before the reload.", startMs: 3000, endMs: 4800 },
        { text: "After the reload.", startMs: 4500, endMs: 6500 },
      ],
    });

    await updateTranscript(FEEDBACK_ID, deps);

    expect(database.transcripts.get(FEEDBACK_ID)?.sentences).toEqual([
      // Runs over the end of its part: ends with that part.
      { text: "Before the reload.", startedAt: T0 + 3000, endedAt: T0 + 4000 },
      {
        text: "After the reload.",
        startedAt: T0 + 14_500,
        endedAt: T0 + 16_500,
      },
    ]);
  });

  it("stores an empty transcript when no sentence is left", async () => {
    const { database, deps } = setUp({
      ok: true,
      language: null,
      sentences: [{ text: "  ", startMs: 0, endMs: 500 }],
    });

    const result = await updateTranscript(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "empty" });
    expect(database.transcripts.get(FEEDBACK_ID)).toEqual({
      state: "empty",
      language: null,
      sentences: [],
      firstSentence: "",
      settledAt: NOW,
    });
  });

  it("does nothing on an instance that does not transcribe", async () => {
    const database = createFakeDatabase();
    database.addNarratedFeedback({}, { transcript: false });
    const getAudio = vi.fn(async () => AUDIO);

    const result = await updateTranscript(FEEDBACK_ID, {
      db: database.db,
      getAudio,
      transcriber: null,
    });

    expect(result).toEqual({ outcome: "not-transcribing" });
    expect(getAudio).not.toHaveBeenCalled();
    expect(database.transcripts.size).toBe(0);
  });

  it("does not call the transcriber again once the transcript settled", async () => {
    const { database, transcriber, deps } = setUp({
      ok: true,
      language: "en",
      sentences: [{ text: "Once.", startMs: 0, endMs: 1000 }],
    });
    await updateTranscript(FEEDBACK_ID, deps);
    const stored = { ...database.transcripts.get(FEEDBACK_ID) };

    const second = await updateTranscript(FEEDBACK_ID, deps);

    expect(second).toEqual({ outcome: "not-pending" });
    expect(transcriber.transcribe).toHaveBeenCalledOnce();
    expect(database.transcripts.get(FEEDBACK_ID)).toEqual(stored);
  });

  it("ends with no error when the Feedback was deleted after the remux", async () => {
    const { database, transcriber, deps } = setUp({
      ok: true,
      language: "en",
      sentences: [{ text: "Gone.", startMs: 0, endMs: 1000 }],
    });
    database.deleteFeedback();

    await expect(updateTranscript(FEEDBACK_ID, deps)).resolves.toEqual({
      outcome: "no-joined-audio",
    });
    expect(transcriber.transcribe).not.toHaveBeenCalled();
  });

  it("ends with no error when the Recording was removed after the remux", async () => {
    const { database, transcriber, deps } = setUp({
      ok: true,
      language: "en",
      sentences: [{ text: "Removed.", startMs: 0, endMs: 1000 }],
    });
    database.transcripts.delete(FEEDBACK_ID);
    database.feedback.set(FEEDBACK_ID, {
      recordingForm: null,
      joinedAudioKey: null,
      joinedAudioContentType: null,
      audioMap: null,
      languageHint: null,
    });

    await expect(updateTranscript(FEEDBACK_ID, deps)).resolves.toEqual({
      outcome: "no-joined-audio",
    });
    expect(transcriber.transcribe).not.toHaveBeenCalled();
  });

  it("writes nothing when the Feedback is deleted during the request", async () => {
    const { database, transcriber, deps } = setUp({
      ok: true,
      language: "en",
      sentences: [{ text: "Late.", startMs: 0, endMs: 1000 }],
    });
    transcriber.transcribe.mockImplementationOnce(async () => {
      database.deleteFeedback();
      return { ok: true, language: "en", sentences: [] };
    });

    await expect(updateTranscript(FEEDBACK_ID, deps)).resolves.toEqual({
      outcome: "not-pending",
    });
    expect(database.transcripts.size).toBe(0);
  });

  it("does not transcribe before the joined file is linked", async () => {
    const { database, transcriber, deps } = setUp({
      ok: true,
      language: "en",
      sentences: [],
    });
    database.addNarratedFeedback({ joinedAudioKey: null, audioMap: null });

    await expect(updateTranscript(FEEDBACK_ID, deps)).resolves.toEqual({
      outcome: "no-joined-audio",
    });
    expect(transcriber.transcribe).not.toHaveBeenCalled();
    expect(database.transcripts.get(FEEDBACK_ID)?.state).toBe("pending");
  });

  it("throws for a retry when the joined file is missing from storage", async () => {
    const { deps } = setUp({ ok: true, language: "en", sentences: [] });

    await expect(
      updateTranscript(FEEDBACK_ID, { ...deps, getAudio: async () => null }),
    ).rejects.toThrow("Joined audio missing from storage.");
  });

  it("makes a text-only answer unavailable at once, with one log line", async () => {
    const { database, transcriber, deps } = setUp({
      ok: false,
      retriable: false,
      reason: "answer has no timestamped segments",
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await updateTranscript(FEEDBACK_ID, deps);

    expect(result).toEqual({ outcome: "unavailable" });
    expect(transcriber.transcribe).toHaveBeenCalledOnce();
    expect(database.transcripts.get(FEEDBACK_ID)).toEqual({
      state: "unavailable",
      language: null,
      sentences: [],
      firstSentence: "",
      settledAt: NOW,
    });
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toContain(
      "answer has no timestamped segments",
    );
  });

  it("makes a rejected key unavailable at once, even on the first attempt", async () => {
    const { database, deps } = setUp({
      ok: false,
      retriable: false,
      reason: "HTTP 401 invalid_api_key",
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await updateTranscript(FEEDBACK_ID, { ...deps, attempt: 1 });

    expect(result).toEqual({ outcome: "unavailable" });
    expect(database.transcripts.get(FEEDBACK_ID)?.state).toBe("unavailable");
    expect(log).toHaveBeenCalledOnce();
    expect(log.mock.calls[0]?.[0]).toContain("HTTP 401 invalid_api_key");
    expect(log.mock.calls[0]?.[0]).not.toContain(AUDIO.toString());
  });

  it("leaves a retriable failure pending and reports another attempt is due", async () => {
    const { database, deps } = setUp({
      ok: false,
      retriable: true,
      reason: "HTTP 503",
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    for (let attempt = 1; attempt < TRANSCRIPTION_ATTEMPTS; attempt++) {
      await expect(
        updateTranscript(FEEDBACK_ID, { ...deps, attempt }),
      ).resolves.toEqual({ outcome: "retry" });
    }
    expect(database.transcripts.get(FEEDBACK_ID)).toMatchObject({
      state: "pending",
      settledAt: null,
    });
  });

  it("makes a retriable failure on the last attempt unavailable", async () => {
    const { database, deps } = setUp({
      ok: false,
      retriable: true,
      reason: "timeout",
    });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await updateTranscript(FEEDBACK_ID, {
      ...deps,
      attempt: TRANSCRIPTION_ATTEMPTS,
    });

    expect(result).toEqual({ outcome: "unavailable" });
    expect(database.transcripts.get(FEEDBACK_ID)).toMatchObject({
      state: "unavailable",
      settledAt: NOW,
    });
  });

  it("spreads five attempts over about an hour", () => {
    expect(TRANSCRIPTION_ATTEMPTS).toBe(5);
    expect(TRANSCRIPTION_RETRY_DELAYS).toEqual(["1m", "5m", "15m", "40m"]);
  });
});
