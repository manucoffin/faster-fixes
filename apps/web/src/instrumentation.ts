export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // An incomplete transcription configuration stops the server here, so the
  // owner never discovers it through unavailable transcripts.
  const { getTranscriptionConfig } =
    await import("@/server/transcription/config");
  getTranscriptionConfig();
}
