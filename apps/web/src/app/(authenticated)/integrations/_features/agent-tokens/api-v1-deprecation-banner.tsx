import {
  API_V1_MIGRATION_GUIDE_URL,
  formatApiV1Day,
} from "@/app/_constants/api-v1-deprecation";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { CalendarClock } from "lucide-react";

type ApiV1DeprecationBannerProps = {
  sunsetAt: Date;
  /** The instance turned v1 off with `API_V1_ENABLED`. */
  ended: boolean;
};

/** Shown above the token list while at least one token still calls v1. */
export function ApiV1DeprecationBanner({
  sunsetAt,
  ended,
}: ApiV1DeprecationBannerProps) {
  return (
    <Alert className="mb-3">
      <CalendarClock />
      <AlertTitle>
        {ended
          ? "REST API v1 has ended"
          : `REST API v1 ends on ${formatApiV1Day(sunsetAt)}`}
      </AlertTitle>
      <AlertDescription>
        {ended ? (
          <p>
            Tokens marked below called v1 in the last 90 days. Their v1 calls
            are now refused. Move them to API v2 or to{" "}
            <code>@fasterfixes/mcp</code> 1.x.
          </p>
        ) : (
          <p>
            Tokens marked below called v1 in the last 90 days. Move them to API
            v2 or to <code>@fasterfixes/mcp</code> 1.x before that date.
          </p>
        )}
        <Button variant="outline" size="sm" className="mt-2" asChild>
          <a href={API_V1_MIGRATION_GUIDE_URL} target="_blank" rel="noreferrer">
            Read the migration guide
          </a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
