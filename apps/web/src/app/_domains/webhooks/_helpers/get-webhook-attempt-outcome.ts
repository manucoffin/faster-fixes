import type {
  DeliveryProgress,
  DeliveryToAttempt,
  EndpointHealth,
} from "../_services/_webhook-delivery-store";
import type { WebhookEndpointEmail } from "../_services/request-webhook-endpoint-email";
import type { WebhookAttemptMode } from "../_types/webhook-attempt-mode";
import { getWebhookAttemptRetryDelay } from "./get-webhook-attempt-retry-delay";
import { isWebhookEndpointDueForDisabling } from "./is-webhook-endpoint-due-for-disabling";

/**
 * What a sent Attempt writes, and the email it asks for. A null `progress`
 * leaves the Delivery as it is, a null `endpointHealth` the endpoint's health
 * fields.
 */
export type WebhookAttemptOutcome = {
  progress: DeliveryProgress | null;
  endpointHealth: EndpointHealth | null;
  /** Set when this Attempt makes Faster Fixes disable the endpoint. */
  disabledAt: Date | null;
  email: WebhookEndpointEmail | null;
};

type Endpoint = Pick<
  DeliveryToAttempt["endpoint"],
  "failingSince" | "failureEmailSent"
>;

const succeeded = (finishedAt: Date): DeliveryProgress => ({
  status: "succeeded",
  nextAttemptAt: null,
  completedAt: finishedAt,
  stopReason: null,
});

const failed = (finishedAt: Date): DeliveryProgress => ({
  status: "failed",
  nextAttemptAt: null,
  completedAt: finishedAt,
  stopReason: null,
});

/** A success ends the Delivery, and the endpoint's failure streak. */
const afterSuccess = (finishedAt: Date): WebhookAttemptOutcome => ({
  progress: succeeded(finishedAt),
  endpointHealth: { failingSince: null, failureEmailSent: false },
  disabledAt: null,
  email: null,
});

/**
 * An automatic failure retries on the schedule or ends the Delivery at its
 * eighth Attempt, then the health rule applies.
 */
function afterAutomaticFailure(
  endpoint: Endpoint,
  failingSince: Date,
  rank: number,
  finishedAt: Date,
): WebhookAttemptOutcome {
  const delayMs = getWebhookAttemptRetryDelay(rank);

  if (isWebhookEndpointDueForDisabling(failingSince, finishedAt)) {
    return {
      progress: {
        ...failed(finishedAt),
        // An eighth failure ran out of Attempts on its own: no stop reason.
        stopReason: delayMs === null ? null : "endpoint_disabled",
      },
      endpointHealth: {
        failingSince,
        failureEmailSent: endpoint.failureEmailSent,
      },
      disabledAt: finishedAt,
      email: "endpointDisabled",
    };
  }

  if (delayMs !== null) {
    return {
      progress: {
        status: "retrying",
        nextAttemptAt: new Date(finishedAt.getTime() + delayMs),
        completedAt: null,
        stopReason: null,
      },
      endpointHealth: {
        failingSince,
        failureEmailSent: endpoint.failureEmailSent,
      },
      disabledAt: null,
      email: null,
    };
  }

  // The Delivery failed as a whole: the "first failed Delivery" email goes
  // once per streak.
  return {
    progress: failed(finishedAt),
    endpointHealth: { failingSince, failureEmailSent: true },
    disabledAt: null,
    email: endpoint.failureEmailSent ? null : "firstFailedDelivery",
  };
}

/**
 * A manual failure leaves the Delivery's status and schedule as they are.
 * It counts for health, but the "first failed Delivery" email belongs to a
 * Delivery running out of Attempts.
 */
function afterManualFailure(
  endpoint: Endpoint,
  failingSince: Date,
  finishedAt: Date,
): WebhookAttemptOutcome {
  const isDisabling = isWebhookEndpointDueForDisabling(
    failingSince,
    finishedAt,
  );
  return {
    progress: null,
    endpointHealth: {
      failingSince,
      failureEmailSent: endpoint.failureEmailSent,
    },
    disabledAt: isDisabling ? finishedAt : null,
    email: isDisabling ? "endpointDisabled" : null,
  };
}

/**
 * What a sent Attempt leaves behind, by mode: the Delivery's progress, the
 * endpoint's health and the email to request. A test Attempt ends its
 * Delivery and never touches health.
 */
export function getWebhookAttemptOutcome({
  mode,
  isSuccess,
  endpoint,
  rank,
  attemptedAt,
  finishedAt,
}: {
  mode: WebhookAttemptMode;
  isSuccess: boolean;
  endpoint: Endpoint;
  /** The rank of the Attempt among the automatic ones; automatic mode only. */
  rank: number;
  attemptedAt: Date;
  finishedAt: Date;
}): WebhookAttemptOutcome {
  if (mode === "test") {
    return {
      progress: isSuccess ? succeeded(finishedAt) : failed(finishedAt),
      endpointHealth: null,
      disabledAt: null,
      email: null,
    };
  }
  if (isSuccess) return afterSuccess(finishedAt);

  const failingSince = endpoint.failingSince ?? attemptedAt;
  return mode === "automatic"
    ? afterAutomaticFailure(endpoint, failingSince, rank, finishedAt)
    : afterManualFailure(endpoint, failingSince, finishedAt);
}
