import { isCloud } from "@/utils/environment/env";
import { getValidSigningSecrets } from "../_helpers/get-valid-signing-secrets";
import { getWebhookAttemptFailureReasonMessage } from "../_helpers/get-webhook-attempt-failure-reason-message";
import { getWebhookAttemptOutcome } from "../_helpers/get-webhook-attempt-outcome";
import { isWebhookEventPayloadDeleted } from "../_helpers/is-webhook-event-payload-deleted";
import { signWebhookRequest } from "../_helpers/sign-webhook-request";
import type { WebhookDestinationPolicy } from "../_helpers/webhook-allowed-ip-ranges";
import type { WebhookAttemptFailureReason } from "../_types/webhook-attempt-failure-reason";
import type { WebhookAttemptMode } from "../_types/webhook-attempt-mode";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import { getWebhookAllowedIpRanges } from "./get-webhook-allowed-ip-ranges";
import { prismaWebhookDeliveryStore } from "./_prisma-webhook-delivery-store";
import type {
  DeliveryToAttempt,
  WebhookDeliveryStore,
} from "./_webhook-delivery-store";
import {
  requestWebhookEndpointEmail,
  type WebhookEndpointEmail,
} from "./request-webhook-endpoint-email";
import { sendWebhookAttempt } from "./send-webhook-attempt";
import { signingSecretCipher } from "./signing-secret-crypto";
import { WebhookAttemptSigningError } from "./webhook-attempt-signing-error";

/** Sent with every Attempt, so a receiver can tell where a request came from. */
const WEBHOOK_USER_AGENT = "FasterFixes-Webhooks/1.0";

type RunWebhookAttemptInput = {
  deliveryId: string;
  mode: WebhookAttemptMode;
};

type RunWebhookAttemptDependencies = {
  store: WebhookDeliveryStore;
  send: typeof sendWebhookAttempt;
  now: () => Date;
  /** Reads a Signing secret's plaintext from its stored ciphertext. */
  readSigningSecret: (secretEncrypted: string) => string;
  policy: WebhookDestinationPolicy;
  /** Asks for an email about the endpoint; called after the write, never throws. */
  requestEmail: (
    email: WebhookEndpointEmail,
    endpointId: string,
  ) => Promise<void>;
};

/**
 * Why no request was sent. For the manual and test modes, each is the reason
 * the screen refuses the redelivery or the test event.
 */
type WebhookAttemptNotSentReason =
  | "deliveryNotFound"
  | "payloadDeleted"
  | "testDelivery"
  | "realDelivery"
  | "deliveryPending"
  | "deliveryOver"
  | "endpointDisabled";

type RunWebhookAttemptResult =
  | {
      isSent: false;
      reason: WebhookAttemptNotSentReason;
      /** Null when the Delivery does not exist. */
      deliveryStatus: WebhookDeliveryStatus | null;
      retryAt: null;
    }
  | {
      isSent: true;
      /** The response code, null when no response was read. */
      statusCode: number | null;
      /** Why no response was read, null when one was. */
      failureReason: WebhookAttemptFailureReason | null;
      durationMs: number;
      deliveryStatus: WebhookDeliveryStatus;
      /** When the next automatic Attempt is due, null when none is. */
      retryAt: Date | null;
    };

const isUnderWay = (status: WebhookDeliveryStatus) =>
  status === "pending" || status === "retrying";

function notSent(
  reason: WebhookAttemptNotSentReason,
  deliveryStatus: WebhookDeliveryStatus | null,
): RunWebhookAttemptResult {
  return { isSent: false, reason, deliveryStatus, retryAt: null };
}

function signAttempt(
  { webhookEvent, endpoint }: DeliveryToAttempt,
  body: string,
  attemptedAt: Date,
  readSigningSecret: RunWebhookAttemptDependencies["readSigningSecret"],
) {
  let secrets;
  try {
    secrets = getValidSigningSecrets(endpoint.signingSecrets, attemptedAt).map(
      (stored) => ({
        ...stored,
        secret: readSigningSecret(stored.secretEncrypted),
      }),
    );
  } catch (error) {
    throw new WebhookAttemptSigningError(
      `Cannot read the Signing secrets of Webhook endpoint ${endpoint.id}.`,
      { cause: error },
    );
  }

  const signature = signWebhookRequest({
    body,
    webhookEventId: webhookEvent.publicId,
    timestamp: attemptedAt,
    secrets,
  });
  if (!signature) {
    throw new WebhookAttemptSigningError(
      `Webhook endpoint ${endpoint.id} has no valid Signing secret.`,
    );
  }
  return signature;
}

/**
 * Why the mode refuses this Delivery before sending, null when it may send.
 * Only the automatic mode fails a Delivery it refuses: a refusal from the
 * screen changes nothing.
 */
function getRefusal(
  mode: WebhookAttemptMode,
  { isTest, status, endpoint }: DeliveryToAttempt,
): WebhookAttemptNotSentReason | null {
  switch (mode) {
    case "automatic":
      if (isTest) return "testDelivery";
      // A manual success, a Disabled endpoint or a deletion ended it: no
      // cancel event is needed to stop the remaining Attempts.
      if (!isUnderWay(status)) return "deliveryOver";
      if (endpoint.disabledAt !== null) return "endpointDisabled";
      return null;
    case "manual":
      if (isTest) return "testDelivery";
      // Not attempted yet: its automatic Attempts are still to come.
      if (status === "pending") return "deliveryPending";
      if (endpoint.disabledAt !== null) return "endpointDisabled";
      return null;
    case "test":
      // Allowed on a Disabled endpoint, to check a fix before enabling.
      if (!isTest) return "realDelivery";
      if (!isUnderWay(status)) return "deliveryOver";
      return null;
  }
}

/** The Delivery's status once the outcome is written. */
function getStatusAfter(
  delivery: DeliveryToAttempt,
  outcome: ReturnType<typeof getWebhookAttemptOutcome>,
): WebhookDeliveryStatus {
  if (outcome.progress) return outcome.progress.status;
  // Disabling fails every Delivery under way to the endpoint, this one too.
  if (outcome.disabledAt && isUnderWay(delivery.status)) return "failed";
  return delivery.status;
}

/**
 * Runs one Attempt of a Delivery: reads the Delivery, its Webhook event and
 * its endpoint as they are now, sends at most one request, records it and
 * says what happens next. Every rule of a Delivery lives here, so the durable
 * function around it decides nothing. The Plan is never read.
 *
 * Throws `WebhookAttemptSigningError`, with nothing sent nor recorded, when
 * the Attempt cannot be signed: the runner retries.
 */
export async function runWebhookAttempt(
  { deliveryId, mode }: RunWebhookAttemptInput,
  {
    store = prismaWebhookDeliveryStore(),
    send = sendWebhookAttempt,
    now = () => new Date(),
    readSigningSecret = signingSecretCipher.decrypt,
    policy = { isCloud: isCloud(), allowedRanges: getWebhookAllowedIpRanges() },
    requestEmail = requestWebhookEndpointEmail,
  }: Partial<RunWebhookAttemptDependencies> = {},
): Promise<RunWebhookAttemptResult> {
  const delivery = await store.findDelivery(deliveryId);
  // The endpoint was deleted, or retention took the Delivery.
  if (!delivery) return notSent("deliveryNotFound", null);

  const { webhookEvent, endpoint } = delivery;

  // A safety net for deletions that did not remove the snapshot themselves,
  // such as a Video deleted with its Feedback.
  if (isWebhookEventPayloadDeleted(webhookEvent)) {
    if (webhookEvent.payload !== null) {
      await store.clearWebhookEventPayload(webhookEvent.id);
    }
    if (!isUnderWay(delivery.status)) {
      return notSent("payloadDeleted", delivery.status);
    }
    await store.failDelivery({
      deliveryId,
      stopReason: "payload_deleted",
      completedAt: now(),
    });
    return notSent("payloadDeleted", "failed");
  }

  const refusal = getRefusal(mode, delivery);
  if (refusal === "endpointDisabled" && mode === "automatic") {
    await store.failDelivery({
      deliveryId,
      stopReason: "endpoint_disabled",
      completedAt: now(),
    });
    return notSent(refusal, "failed");
  }
  if (refusal) return notSent(refusal, delivery.status);

  const attemptedAt = now();
  const body = JSON.stringify(webhookEvent.payload);
  const headers = {
    ...signAttempt(delivery, body, attemptedAt, readSigningSecret),
    "content-type": "application/json",
    "user-agent": WEBHOOK_USER_AGENT,
  };

  const outcome = await send({ url: endpoint.url, headers, body, policy });
  // Manual and test Attempts take no rank among the automatic ones.
  const rank =
    mode === "automatic"
      ? (await store.countAutomaticAttempts(deliveryId)) + 1
      : 0;
  const write = getWebhookAttemptOutcome({
    mode,
    isSuccess: outcome.isSuccess,
    endpoint,
    rank,
    attemptedAt,
    finishedAt: now(),
  });

  const isResponse = outcome.kind === "response";
  await store.recordAttempt({
    deliveryId,
    attempt: {
      attemptedAt,
      durationMs: outcome.durationMs,
      responseStatus: isResponse ? outcome.statusCode : null,
      failureReason: isResponse
        ? null
        : getWebhookAttemptFailureReasonMessage(outcome.reason),
      responseBody: isResponse ? outcome.responseExcerpt : null,
      requestHeaders: headers,
      isManual: mode === "manual",
    },
    progress: write.progress,
    endpointHealth: write.endpointHealth,
    disabledAt: write.disabledAt,
  });
  // After the write, so a mailer problem can never undo or fail the Attempt.
  if (write.email) await requestEmail(write.email, endpoint.id);

  return {
    isSent: true,
    statusCode: isResponse ? outcome.statusCode : null,
    failureReason: isResponse ? null : outcome.reason,
    durationMs: outcome.durationMs,
    deliveryStatus: getStatusAfter(delivery, write),
    retryAt:
      mode === "automatic" ? (write.progress?.nextAttemptAt ?? null) : null,
  };
}

export type RunWebhookAttemptOutput = Awaited<
  ReturnType<typeof runWebhookAttempt>
>;
