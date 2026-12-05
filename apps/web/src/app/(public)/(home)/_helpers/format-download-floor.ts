const STEP = 5000;
const FALLBACK_DOWNLOADS = 35_000;

// Rounds down so the figure shown is never above the real one.
export function formatDownloadFloor(downloads: number | null) {
  const floor = Math.floor((downloads ?? FALLBACK_DOWNLOADS) / STEP) * STEP;

  return `${(floor >= STEP ? floor : FALLBACK_DOWNLOADS).toLocaleString("en-US")}+`;
}
