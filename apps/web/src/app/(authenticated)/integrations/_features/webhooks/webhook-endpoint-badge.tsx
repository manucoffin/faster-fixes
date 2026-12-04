import { Badge } from "@workspace/ui/components/badge";

type WebhookEndpointBadgeProps = {
  isDisabled: boolean;
};

/** Active or Disabled, as the list row and the endpoint page header show it. */
export function WebhookEndpointBadge({
  isDisabled,
}: WebhookEndpointBadgeProps) {
  return (
    <Badge variant={isDisabled ? "secondary" : "outline"}>
      {isDisabled ? "Disabled" : "Active"}
    </Badge>
  );
}
