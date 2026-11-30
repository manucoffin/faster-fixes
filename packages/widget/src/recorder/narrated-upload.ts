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
  return {
    recordingId: take.recordingId,
    data: {
      ...details,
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

/** Sends a take in one request. Never rejects: a failure is an outcome. */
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
  try {
    return await client.sendNarratedRecording(
      toNarratedUpload(take, details, languageHint),
      reviewerToken,
      { ...(onProgress && { onProgress }) },
    );
  } catch {
    return { outcome: "failed", status: 0 };
  }
}
