/** A maximum duration in seconds as Plan copy writes it: "1 minute", "3 minutes". */
export function formatDurationInMinutes(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}
