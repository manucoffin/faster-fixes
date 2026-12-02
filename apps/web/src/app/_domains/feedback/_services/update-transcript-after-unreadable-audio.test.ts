import type { prisma } from "@workspace/db";
import { describe, expect, it } from "vitest";

import { updateTranscriptAfterUnreadableAudio } from "./update-transcript-after-unreadable-audio";

const FEEDBACK_ID = "feedback_narrated_1";
const NOW = new Date("2026-12-01T12:00:00Z");

type TranscriptRow = { state: string; settledAt: Date | null };

function createFakeDatabase(transcript: TranscriptRow | null) {
  const transcripts = new Map<string, TranscriptRow>();
  if (transcript) transcripts.set(FEEDBACK_ID, transcript);
  const client = {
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
  return { db: client as unknown as typeof prisma, transcripts };
}

describe("updateTranscriptAfterUnreadableAudio", () => {
  it("makes a pending transcript unavailable", async () => {
    const { db, transcripts } = createFakeDatabase({
      state: "pending",
      settledAt: null,
    });

    const result = await updateTranscriptAfterUnreadableAudio(FEEDBACK_ID, {
      db,
      transcribes: true,
      now: () => NOW,
    });

    expect(result).toEqual({ outcome: "unavailable" });
    expect(transcripts.get(FEEDBACK_ID)).toEqual({
      state: "unavailable",
      settledAt: NOW,
    });
  });

  it("writes nothing on an instance that does not transcribe", async () => {
    const { db, transcripts } = createFakeDatabase({
      state: "pending",
      settledAt: null,
    });

    const result = await updateTranscriptAfterUnreadableAudio(FEEDBACK_ID, {
      db,
      transcribes: false,
    });

    expect(result).toEqual({ outcome: "not-transcribing" });
    expect(transcripts.get(FEEDBACK_ID)).toEqual({
      state: "pending",
      settledAt: null,
    });
  });

  it("leaves a settled transcript alone", async () => {
    const { db, transcripts } = createFakeDatabase({
      state: "ready",
      settledAt: null,
    });

    const result = await updateTranscriptAfterUnreadableAudio(FEEDBACK_ID, {
      db,
      transcribes: true,
    });

    expect(result).toEqual({ outcome: "not-pending" });
    expect(transcripts.get(FEEDBACK_ID)?.state).toBe("ready");
  });

  it("ends with no error when there is no transcript", async () => {
    const { db } = createFakeDatabase(null);

    await expect(
      updateTranscriptAfterUnreadableAudio(FEEDBACK_ID, {
        db,
        transcribes: true,
      }),
    ).resolves.toEqual({ outcome: "not-pending" });
  });
});
