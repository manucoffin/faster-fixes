import { cn } from "@workspace/ui/lib/utils";

type WebhookDeliveryResponseProps = {
  responseStatus: number | null;
  durationMs: number | null;
};

/** An Attempt's response code, or "No response", and its duration. */
export function WebhookDeliveryResponse({
  responseStatus,
  durationMs,
}: WebhookDeliveryResponseProps) {
  const isSuccess =
    responseStatus !== null && responseStatus >= 200 && responseStatus < 300;
  return (
    <span className="inline-flex items-center gap-2 text-xs whitespace-nowrap text-muted-foreground">
      <code
        className={cn(
          "rounded-sm px-1.5 py-0.5",
          isSuccess
            ? "bg-success/10 text-success"
            : "bg-destructive/10 text-destructive",
        )}
      >
        {responseStatus ?? "No response"}
      </code>
      {durationMs !== null && formatDuration(durationMs)}
    </span>
  );
}

function formatDuration(durationMs: number) {
  return durationMs < 1000
    ? `${durationMs} ms`
    : `${(durationMs / 1000).toFixed(1)} s`;
}
