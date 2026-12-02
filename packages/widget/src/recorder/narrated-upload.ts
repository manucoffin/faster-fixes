import type {
  LanguageHint,
  NarratedRecordingUpload,
  NarratedRecordingUploadResult,
} from "@fasterfixes/core";

import type {
  NarratedFeedbackDetails,
  NarratedSendOptions,
  NarratedTake,
} from "./contract.js";

/**
 * The layout of a narrated Recording's events file: a gzip-compressed JSON
 * array of rrweb events, starting with a full snapshot, possibly holding
 * several. Numbered after the automatic form's 1, so a reader never takes one
 * form for the other.
 */
export const NARRATED_RECORDING_FORMAT_VERSION = 2;

// The server's limits on the hint; anything beyond is noise for a transcriber.
const MAX_LANGUAGES = 20;
const MAX_LANGUAGE_TAG_LENGTH = 35;

type LanguageSource = {
  languages: readonly string[];
  documentLang: string;
};

/** What the browser and the page say about the language the Reviewer speaks. */
export function readLanguageHint({
  languages,
  documentLang,
}: LanguageSource): LanguageHint {
  const lang = documentLang.trim();
  return {
    languages: languages
      .filter((tag) => tag.length <= MAX_LANGUAGE_TAG_LENGTH)
      .slice(0, MAX_LANGUAGES),
    ...(lang !== "" &&
      lang.length <= MAX_LANGUAGE_TAG_LENGTH && { documentLang: lang }),
  };
}

/** The one request that carries a take, its Feedback data and every segment. */
export function toNarratedUpload(
  take: NarratedTake,
  details: NarratedFeedbackDetails,
  languageHint: LanguageHint,
): NarratedRecordingUpload {
  // Read at "Send": it took entries until now.
  const trail = take.trail();
  return {
    recordingId: take.recordingId,
    data: {
      ...details,
      ...(trail && { diagnosticTrail: trail }),
      pageUrl: take.pageUrl,
      durationMs: take.durationMs,
      formatVersion: NARRATED_RECORDING_FORMAT_VERSION,
      languageHint,
      audioSegments: take.audio.map(
        ({ contentType, startedAt, durationMs }) => ({
          contentType,
          startedAt,
          durationMs,
        }),
      ),
    },
    events: take.events,
    audio: take.audio.map(
      ({ bytes, contentType }) => new Blob([bytes], { type: contentType }),
    ),
  };
}

/**
 * Sends a take in one request, and erases it from the origin once sent. Never
 * rejects: a failure is an outcome, and the take stays on the origin.
 */
export async function sendNarratedRecording(
  take: NarratedTake,
  details: NarratedFeedbackDetails,
  { client, reviewerToken, onProgress }: NarratedSendOptions,
): Promise<NarratedRecordingUploadResult> {
  if (!client.sendNarratedRecording) return { outcome: "failed", status: 0 };
  const languageHint = readLanguageHint({
    languages: navigator.languages,
    documentLang: document.documentElement.lang,
  });
  // Advisory: a store that cannot record the request does not block the send.
  await take.kept.requestSend();
  let result: NarratedRecordingUploadResult;
  try {
    result = await client.sendNarratedRecording(
      toNarratedUpload(take, details, languageHint),
      reviewerToken,
      { ...(onProgress && { onProgress }) },
    );
  } catch {
    return { outcome: "failed", status: 0 };
  }
  // Sent means stored on the server: nothing is left on the origin.
  if (result.outcome === "sent") await take.kept.erase();
  return result;
}
