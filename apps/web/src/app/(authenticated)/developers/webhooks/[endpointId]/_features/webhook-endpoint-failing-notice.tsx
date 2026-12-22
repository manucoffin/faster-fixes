import type { WebhookEndpointHealth } from "@/app/_domains/webhooks/_types/webhook-endpoint-health";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { TriangleAlert } from "lucide-react";

type WebhookEndpointFailingNoticeProps = {
  health: Extract<WebhookEndpointHealth, { kind: "failing" }>;
};

function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Under the header while the endpoint's Attempts fail: since when, and how
 * long before it is Disabled.
 */
export function WebhookEndpointFailingNotice({
  health,
}: WebhookEndpointFailingNoticeProps) {
  return (
    <Alert>
      <TriangleAlert />
      <AlertTitle>Failing since {formatDate(health.since)}.</AlertTitle>
      <AlertDescription>
        <p>
          Events are still sent and retried.{" "}
          {health.disablesAtNextFailure
            ? "If no attempt succeeds, this endpoint is disabled at the next failed attempt."
            : `If no attempt succeeds, this endpoint is disabled on ${formatDate(health.disablesAt)}.`}
        </p>
      </AlertDescription>
    </Alert>
  );
}
