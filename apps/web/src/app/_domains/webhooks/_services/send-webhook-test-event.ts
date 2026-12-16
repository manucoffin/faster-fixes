import { NotFoundError } from "@/server/errors/domain-errors";
import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";
import { buildTestWebhookEventInput } from "../_helpers/build-test-webhook-event-input";
import { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import { generateWebhookEventId } from "../_helpers/generate-webhook-event-id";
import { getWebhookAttemptFailureReasonMessage } from "../_helpers/get-webhook-attempt-failure-reason-message";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { prismaWebhookTestEventStore } from "./_prisma-webhook-test-event-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { WebhookTestEventStore } from "./_webhook-test-event-store";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksConfigured } from "./require-webhooks-configured";
import { requireWebhooksFeature } from "./require-webhooks-feature";
import { runWebhookAttempt } from "./run-webhook-attempt";
import type { SendWebhookTestEventInput } from "./send-webhook-test-event.schema";
import { isWebhooksConfigured } from "./signing-secret-crypto";

type SendWebhookTestEventDependencies = {
  endpointStore: WebhookEndpointStore;
  testEventStore: WebhookTestEventStore;
  now: () => Date;
  hasWebhooksFeature: (organizationId: string) => Promise<boolean>;
  isConfigured: boolean;
  generateId: () => string;
  baseUrl: string;
  /** The Attempt service's own dependencies, passed through. */
  attempt: NonNullable<Parameters<typeof runWebhookAttempt>[1]>;
};

/**
 * Sends a sample Webhook event of the chosen type to an endpoint, Disabled or
 * not: builds the payload on the fictitious Feedback with the real builder,
 * stores it as a test Webhook event with one test Delivery, and runs its one
 * Attempt in test mode, which never touches the endpoint's health nor sends
 * an email. No internal start event: the durable Delivery function never sees
 * a test Delivery.
 *
 * Throws `WebhookAttemptSigningError` when the Attempt cannot be signed.
 */
export async function sendWebhookTestEvent(
  { endpointId, type, userId }: SendWebhookTestEventInput & { userId: string },
  {
    endpointStore = prismaWebhookEndpointStore(),
    testEventStore = prismaWebhookTestEventStore(),
    now = () => new Date(),
    hasWebhooksFeature = hasWebhooksFeatureInPlan,
    isConfigured = isWebhooksConfigured(),
    generateId = () => generateWebhookEventId({ isTest: true }),
    baseUrl = getAuthBaseUrl(),
    attempt = {},
  }: Partial<SendWebhookTestEventDependencies> = {},
) {
  const endpoint = await requireWebhookEndpointManager(
    { endpointId, userId },
    endpointStore,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);
  requireWebhooksConfigured(isConfigured);

  const occurredAt = now();
  const publicId = generateId();
  const payload = buildWebhookEventPayload(
    buildTestWebhookEventInput({
      type,
      id: publicId,
      organizationId: endpoint.organizationId,
      baseUrl,
      now: occurredAt,
    }),
  );

  const { deliveryId } = await testEventStore.createTestDelivery({
    publicId,
    type,
    organizationId: endpoint.organizationId,
    occurredAt,
    createdAt: occurredAt,
    payload,
    payloadVersion: endpoint.payloadVersion,
    endpointId: endpoint.id,
  });

  const result = await runWebhookAttempt(
    { deliveryId, mode: "test" },
    { now, ...attempt },
  );
  // A test Delivery just created is always sent; the endpoint was deleted in between.
  if (!result.isSent) {
    throw new NotFoundError("Endpoint not found.");
  }

  return {
    deliveryId,
    statusCode: result.statusCode,
    /** The failure reason's sentence, null when a response was read. */
    failureReason: result.failureReason
      ? getWebhookAttemptFailureReasonMessage(result.failureReason)
      : null,
    durationMs: result.durationMs,
  };
}

export type SendWebhookTestEventOutput = Awaited<
  ReturnType<typeof sendWebhookTestEvent>
>;
