import type { WebhookDeliveryStatus } from "@/app/_domains/webhooks/_types/webhook-delivery-status";
import { cn } from "@workspace/ui/lib/utils";

const DELIVERY_STATUS: Record<
  WebhookDeliveryStatus,
  { label: string; dot: string }
> = {
  pending: { label: "Pending", dot: "bg-muted-foreground" },
  retrying: { label: "Retrying", dot: "bg-amber-500" },
  succeeded: { label: "Succeeded", dot: "bg-success" },
  failed: { label: "Failed", dot: "bg-destructive" },
};

type WebhookDeliveryStatusLabelProps = {
  status: WebhookDeliveryStatus;
};

/** A Delivery's status as a dot and its word. */
export function WebhookDeliveryStatusLabel({
  status,
}: WebhookDeliveryStatusLabelProps) {
  const { label, dot } = DELIVERY_STATUS[status];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={cn("size-1.5 rounded-full", dot)} aria-hidden />
      {label}
    </span>
  );
}
