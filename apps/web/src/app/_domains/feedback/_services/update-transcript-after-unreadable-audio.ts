import type { prisma } from "@workspace/db";

export type UpdateTranscriptAfterUnreadableAudioResult = {
  /** `unavailable`: the job sends the settled event. */
  outcome: "unavailable" | "not-pending" | "not-transcribing";
};

/**
 * Makes a pending transcript unavailable once the remux found the audio
 * unreadable. The segments stay, so a later manual try can succeed. Writes
 * nothing on an instance that does not transcribe.
 */
export async function updateTranscriptAfterUnreadableAudio(
  feedbackId: string,
  {
    db,
    transcribes,
    now = () => new Date(),
  }: { db: typeof prisma; transcribes: boolean; now?: () => Date },
): Promise<UpdateTranscriptAfterUnreadableAudioResult> {
  if (!transcribes) return { outcome: "not-transcribing" };
  // Conditional, so a transcript settled or removed meanwhile is left alone.
  const settled = await db.feedbackTranscript.updateMany({
    where: { feedbackId, state: "pending" },
    data: { state: "unavailable", settledAt: now() },
  });
  if (settled.count === 0) return { outcome: "not-pending" };
  return { outcome: "unavailable" };
}
