import { formatTimecode } from "@/app/_domains/video/_helpers/format-timecode";
import { Mic } from "lucide-react";

type NarratedRecordingChipProps = {
  durationMs: number;
};

export function NarratedRecordingChip({
  durationMs,
}: NarratedRecordingChipProps) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 rounded border border-border bg-background px-1.5 py-px text-[11px] font-medium text-muted-foreground"
      title="Narrated recording"
    >
      <Mic className="size-3" aria-hidden />
      <span className="sr-only">Narrated recording, </span>
      <span className="font-mono tabular-nums">
        {formatTimecode(durationMs)}
      </span>
    </span>
  );
}
