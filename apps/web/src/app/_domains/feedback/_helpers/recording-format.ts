// What the dashboard knows of the file format the Widget writes, shared by the
// server-side reader, the derivation of steps and the browser-side reader.

/**
 * The replay format version of each Recording form (ADR-0027). The forms share
 * one numbering, so a file's version names its form.
 */
export const RECORDING_FORMAT_VERSION_BY_FORM = {
  automatic: 1,
  narrated: 2,
} as const;

/** The replay format versions the dashboard reads. */
export const RECORDING_FORMAT_VERSIONS: ReadonlySet<number> = new Set(
  Object.values(RECORDING_FORMAT_VERSION_BY_FORM),
);

// The upload is capped at 4 MB of gzip; DOM snapshots rarely compress past
// 15:1, so this bound only stops a file built to inflate.
export const RECORDING_MAX_DECOMPRESSED_BYTES = 64 * 1024 * 1024;

/** The tag of the custom event the Widget writes when a Recording starts with its page. */
export const PAGE_SESSION_TAG = "fasterfixes/page-session";

/**
 * The structural maximum of a narrated Recording (ADR-0029), on every Plan and
 * self-hosted, until Plans set their own.
 */
export const NARRATED_RECORDING_MAX_DURATION_SECONDS = 300;
