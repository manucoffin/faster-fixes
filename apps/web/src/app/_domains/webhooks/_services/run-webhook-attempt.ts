import { isCloud } from "@/utils/environment/env";
import { getValidSigningSecrets } from "../_helpers/get-valid-signing-secrets";
import { getWebhookAttemptFailureReasonMessage } from "../_helpers/get-webhook-attempt-failure-reason-message";
import { getWebhookAttemptRetryDelay } from "../_helpers/get-webhook-attempt-retry-delay";
import { isWebhookEventPayloadDeleted } from "../_helpers/is-webhook-event-payload-deleted";
import { signWebhookRequest } from "../_helpers/sign-webhook-request";
import type { WebhookDestinationPolicy } from "../_helpers/webhook-allowed-ip-ranges";
import type { WebhookAttemptFailureReason } from "../_types/webhook-attempt-failure-reason";
import type { WebhookDeliveryStatus } from "../_types/webhook-delivery-status";
import { getWebhookAllowedIpRanges } from "./get-webhook-allowed-ip-ranges";
import { prismaWebhookDeliveryStore } from "./_prisma-webhook-delivery-store";
import type {
  DeliveryProgress,
  DeliveryToAttempt,
  WebhookDeliveryStore,
} from "./_webhook-delivery-store";
import { sendWebhookAttempt } from "./send-webhook-attempt";
import { signingSecretCipher } from "./signing-secret-crypto";
import { WebhookAttemptSigningError } from "./webhook-attempt-signing-error";

/** Sent with every Attempt, so a receiver can tell where a request came from. */
const WEBHOOK_USER_AGENT = "FasterFixes-Webhooks/1.0";

/**
 * How the Attempt is run. `automatic` is the durable Delivery function's; the
 * manual and test modes join it for redelivery and the test event.
 */
type RunWebhookAttemptMode = "automatic";

type RunWebhookAttemptInput = {
  deliveryId: string;
  mode: RunWebhookAttemptMode;
};

type RunWebhookAttemptDependencies = {
  store: WebhookDeliveryStore;
  send: typeof sendWebhookAttempt;
  now: () => Date;
  /** Reads a Signing secret's plaintext from its stored ciphertext. */
  readSigningSecret: (secretEncrypted: string) => string;
  policy: WebhookDestinationPolicy;
};

/** Why no request was sent. */
type WebhookAttemptNotSentReason =
  | "deliveryNotFound"
  | "payloadDeleted"
  | "testDelivery"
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
 * Runs one Attempt of a Delivery: reads the Delivery, its Webhook event and
 * its endpoint as they are now, sends at most one request, records it and
 * says what happens next. Every rule of a Delivery lives here, so the durable
 * function around it decides nothing. The Plan is never read.
 *
 * Throws `WebhookAttemptSigningError`, with nothing sent nor recorded, when
 * the Attempt cannot be signed: the runner retries.
 */
export async function runWebhookAttempt(
  { deliveryId }: RunWebhookAttemptInput,
  {
    store = prismaWebhookDeliveryStore(),
    send = sendWebhookAttempt,
    now = () => new Date(),
    readSigningSecret = signingSecretCipher.decrypt,
    policy = { isCloud: isCloud(), allowedRanges: getWebhookAllowedIpRanges() },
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

  if (delivery.isTest) return notSent("testDelivery", delivery.status);
  // A manual success, a Disabled endpoint or a deletion ended it: no cancel
  // event is needed to stop the remaining Attempts.
  if (!isUnderWay(delivery.status)) {
    return notSent("deliveryOver", delivery.status);
  }

  if (endpoint.disabledAt !== null) {
    await store.failDelivery({
      deliveryId,
      stopReason: "endpoint_disabled",
      completedAt: now(),
    });
    return notSent("endpointDisabled", "failed");
  }

  const attemptedAt = now();
  const body = JSON.stringify(webhookEvent.payload);
  const headers = {
    ...signAttempt(delivery, body, attemptedAt, readSigningSecret),
    "content-type": "application/json",
    "user-agent": WEBHOOK_USER_AGENT,
  };

  const outcome = await send({ url: endpoint.url, headers, body, policy });
  const rank = (await store.countAutomaticAttempts(deliveryId)) + 1;
  const finishedAt = now();

  let progress: DeliveryProgress;
  if (outcome.isSuccess) {
    progress = {
      status: "succeeded",
      nextAttemptAt: null,
      completedAt: finishedAt,
    };
  } else {
    const delayMs = getWebhookAttemptRetryDelay(rank);
    progress =
      delayMs === null
        ? { status: "failed", nextAttemptAt: null, completedAt: finishedAt }
        : {
            status: "retrying",
            nextAttemptAt: new Date(finishedAt.getTime() + delayMs),
            completedAt: null,
          };
  }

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
      isManual: false,
    },
    progress,
  });

  return {
    isSent: true,
    statusCode: isResponse ? outcome.statusCode : null,
    failureReason: isResponse ? null : outcome.reason,
    durationMs: outcome.durationMs,
    deliveryStatus: progress.status,
    retryAt: progress.nextAttemptAt,
  };
}

export type RunWebhookAttemptOutput = Awaited<
  ReturnType<typeof runWebhookAttempt>
>;
