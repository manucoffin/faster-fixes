import { NotFoundError } from "@/server/errors/domain-errors";
import { getWebhookAttemptFailureReasonMessage } from "../_helpers/get-webhook-attempt-failure-reason-message";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookDeliveryStore } from "./_prisma-webhook-delivery-store";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import type { WebhookDeliveryStore } from "./_webhook-delivery-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { WebhookManager } from "../_types/webhook-manager";
import type { RedeliverWebhookDeliveryInput } from "./redeliver-webhook-delivery.schema";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksConfigured } from "./require-webhooks-configured";
import { requireWebhooksFeature } from "./require-webhooks-feature";
import { runWebhookAttempt } from "./run-webhook-attempt";
import { isWebhooksConfigured } from "./signing-secret-crypto";
import { WebhookRedeliveryRefusedError } from "../_helpers/webhook-redelivery-refused-error";

type RedeliverWebhookDeliveryDependencies = {
  endpointStore: WebhookEndpointStore;
  deliveryStore: WebhookDeliveryStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  isConfigured: boolean;
  /** The Attempt service's other dependencies, passed through. */
  attempt: Omit<
    NonNullable<Parameters<typeof runWebhookAttempt>[1]>,
    "store" | "now"
  >;
};

/**
 * Sends a Delivery of an endpoint again at once, as one manual Attempt, for a
 * Member or an API token, and says how it went: the same event, `id` and
 * body, signed again. Decides nothing about the Delivery: the Attempt service's
 * manual mode does, and its refusals reach the caller as
 * `WebhookRedeliveryRefusedError`, or "not found" when the Delivery is gone.
 *
 * Throws `WebhookAttemptSigningError`, with nothing sent nor recorded, when
 * the Attempt cannot be signed.
 */
export async function redeliverWebhookDelivery(
  {
    endpointId,
    deliveryId,
    ...manager
  }: RedeliverWebhookDeliveryInput & WebhookManager,
  {
    endpointStore = prismaWebhookEndpointStore(),
    deliveryStore = prismaWebhookDeliveryStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    isConfigured = isWebhooksConfigured(),
    attempt = {},
  }: Partial<RedeliverWebhookDeliveryDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, ...manager },
    endpointStore,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);
  requireWebhooksConfigured(isConfigured);

  // A Delivery is addressed with its endpoint: another endpoint's is unknown.
  const delivery = await deliveryStore.findDelivery(deliveryId);
  if (delivery?.endpoint.id !== endpoint.id) {
    throw new NotFoundError("Delivery not found.");
  }

  const result = await runWebhookAttempt(
    { deliveryId, mode: "manual" },
    { ...attempt, store: deliveryStore, now },
  );

  if (!result.isSent) {
    switch (result.reason) {
      case "deliveryPending":
      case "testDelivery":
      case "payloadDeleted":
      case "endpointDisabled":
        throw new WebhookRedeliveryRefusedError(result.reason);
      // Gone since the read (endpoint deleted, retention), or a reason of the
      // automatic and test modes, never given in manual mode.
      case "deliveryNotFound":
      case "deliveryOver":
      case "realDelivery":
        throw new NotFoundError("Delivery not found.");
    }
  }

  return {
    statusCode: result.statusCode,
    /** The failure reason's sentence, null when a response was read. */
    failureReason: result.failureReason
      ? getWebhookAttemptFailureReasonMessage(result.failureReason)
      : null,
    durationMs: result.durationMs,
    deliveryStatus: result.deliveryStatus,
  };
}

export type RedeliverWebhookDeliveryOutput = Awaited<
  ReturnType<typeof redeliverWebhookDelivery>
>;
