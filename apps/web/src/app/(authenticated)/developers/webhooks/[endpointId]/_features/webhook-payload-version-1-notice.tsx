import {
  API_V1_MIGRATION_GUIDE_URL,
  formatApiV1Day,
  getApiV1Deprecation,
} from "@/app/_constants/api-v1-deprecation";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { CalendarClock } from "lucide-react";

/**
 * Under the header of a version 1 endpoint still before the end: when
 * version 1 ends, and how to move without losing or doubling an event.
 */
export function WebhookPayloadVersion1Notice() {
  const deprecation = getApiV1Deprecation();

  return (
    <Alert>
      <CalendarClock />
      <AlertTitle>
        {deprecation
          ? `Payload version 1 ends on ${formatApiV1Day(deprecation.sunsetAt)}`
          : "Payload version 1 ends with REST API v1"}
      </AlertTitle>
      <AlertDescription>
        <p>
          This endpoint was created before version 2 and is sent the version 1
          payload until then. To move, add an endpoint, which receives version
          2, run both, then delete this one. Both receive each event under the
          same id.
        </p>
        <Button variant="outline" size="sm" className="mt-2" asChild>
          <a
            href={`${API_V1_MIGRATION_GUIDE_URL}#webhook-endpoints`}
            target="_blank"
            rel="noreferrer"
          >
            Read the migration guide
          </a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
