import type { WebhookEndpointHealth } from "@/app/_domains/webhooks/_types/webhook-endpoint-health";
import { Badge } from "@workspace/ui/components/badge";

type WebhookEndpointBadgeProps = {
  health: WebhookEndpointHealth["kind"];
};

const BADGES = {
  active: { label: "Active", variant: "outline" },
  failing: { label: "Failing", variant: "destructive" },
  disabled: { label: "Disabled", variant: "secondary" },
} as const;

/**
 * Active, Failing or Disabled, as the list row and the endpoint page header
 * show it.
 */
export function WebhookEndpointBadge({ health }: WebhookEndpointBadgeProps) {
  const { label, variant } = BADGES[health];
  return <Badge variant={variant}>{label}</Badge>;
}
