/** Transcripts by Feedback id, with the compare-and-set on `state` they are written by. */
export function fakeTranscriptTable<TRow extends { state: string }>() {
  const transcripts = new Map<string, TRow>();
  const feedbackTranscript = {
    updateMany: async ({
      where,
      data,
    }: {
      where: { feedbackId: string; state: string };
      data: Partial<TRow>;
    }) => {
      const row = transcripts.get(where.feedbackId);
      if (!row || row.state !== where.state) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
  };
  return { transcripts, feedbackTranscript };
}
