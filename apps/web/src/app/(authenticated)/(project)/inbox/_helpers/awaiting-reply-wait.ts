// The compact wait of the summary strip and the Archive chip: "45m", "20h", "3d".
export function formatAwaitingReplyWait(since: Date, now: Date) {
  const minutes = Math.max(
    1,
    Math.floor((now.getTime() - since.getTime()) / 60_000),
  );
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
