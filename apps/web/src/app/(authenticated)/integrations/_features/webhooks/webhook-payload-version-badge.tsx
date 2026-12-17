import { Badge } from "@workspace/ui/components/badge";

type WebhookPayloadVersionBadgeProps = {
  payloadVersion: number;
};

/**
 * "Version 1" on an endpoint created before version 2, as the list row and
 * the endpoint page header show it. Nothing on the current version.
 */
export function WebhookPayloadVersionBadge({
  payloadVersion,
}: WebhookPayloadVersionBadgeProps) {
  if (payloadVersion !== 1) return null;
  return <Badge variant="outline">Version 1</Badge>;
}
