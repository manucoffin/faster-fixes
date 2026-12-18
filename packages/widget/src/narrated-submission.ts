import { ApiError } from "@fasterfixes/core";
import type { NarratedRecordingUploadResult } from "@fasterfixes/core";

import type { ReviewerIdentity } from "./visitor-identity.js";

/**
 * Sends a narrated Recording, first creating the Reviewer under the name
 * typed when the browser has no identity. Never rejects: a refused creation is
 * a failed send with its status, so the take stays on the device. A retry
 * sends the same secret and the same Recording identifier, so it creates no
 * second Reviewer and no second Feedback.
 */
export async function sendNarratedAsReviewer({
  identity,
  send,
}: {
  identity: Pick<ReviewerIdentity, "ensure" | "name">;
  send: (reviewerToken: string) => Promise<NarratedRecordingUploadResult>;
}): Promise<NarratedRecordingUploadResult> {
  let token: string;
  try {
    token = await identity.ensure(identity.name);
  } catch (error) {
    return {
      outcome: "failed",
      status: error instanceof ApiError ? error.status : 0,
    };
  }
  return send(token);
}

/**
 * Whether a failed send is shown with the neutral sentence on an Open origin:
 * a limit, or the origin closed while the page was open. A Plan's refusal has
 * an outcome of its own.
 */
export function isOpenNarratedRefusal(result: NarratedRecordingUploadResult) {
  return (
    result.outcome === "failed" &&
    (result.status === 429 || result.status === 403)
  );
}
