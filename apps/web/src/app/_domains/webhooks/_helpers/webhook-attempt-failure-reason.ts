import { z } from "zod";

// Why an Attempt read no response, a closed list the sender returns and the
// log turns into a sentence. A response with a non-2xx code is not one of
// them: it fails with its code.
export const WebhookAttemptFailureReasonEnum = z.enum([
  "blockedDestination",
  "timeout",
  "dnsFailure",
  "connectionFailure",
  "tlsFailure",
  "schemeRefused",
  "other",
]);
