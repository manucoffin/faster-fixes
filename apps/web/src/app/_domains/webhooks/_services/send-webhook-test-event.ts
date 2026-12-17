import { NotFoundError } from "@/server/errors/domain-errors";
import { getAuthBaseUrl } from "@/utils/url/get-auth-base-url";
import { buildTestWebhookEventInput } from "../_helpers/build-test-webhook-event-input";
import { buildTestWebhookEventVersion2Input } from "../_helpers/build-test-webhook-event-version-2-input";
import { buildWebhookEventPayload } from "../_helpers/build-webhook-event-payload";
import { buildWebhookEventPayloadVersion2 } from "../_helpers/build-webhook-event-payload-version-2";
import { generateWebhookEventId } from "../_helpers/generate-webhook-event-id";
import { getWebhookAttemptFailureReasonMessage } from "../_helpers/get-webhook-attempt-failure-reason-message";
import { hasWebhooksFeatureInPlan } from "./has-webhooks-feature-in-plan";
import { prismaWebhookEndpointStore } from "./_prisma-webhook-endpoint-store";
import { prismaWebhookTestEventStore } from "./_prisma-webhook-test-event-store";
import type { WebhookEndpointStore } from "./_webhook-endpoint-store";
import type { WebhookTestEventStore } from "./_webhook-test-event-store";
import { requirePayloadVersionEventTypes } from "./require-payload-version-event-types";
import { requireWebhookEndpointManager } from "./require-webhook-endpoint-manager";
import { requireWebhooksConfigured } from "./require-webhooks-configured";
import { requireWebhooksFeature } from "./require-webhooks-feature";
import { runWebhookAttempt } from "./run-webhook-attempt";
import type { WebhookManager } from "../_types/webhook-manager";
import { WebhookTestEventTypeNotRegisteredError } from "../_helpers/webhook-refusal-errors";
import type { WebhookEventType } from "../_types/webhook-event-type";
import { isWebhooksConfigured } from "./signing-secret-crypto";

type TestPayloadOptions = Parameters<
  typeof buildTestWebhookEventVersion2Input
>[0];

/**
 * The body of a test Webhook event in the endpoint's Payload version, by that
 * version's own builder. Only called with a version whose catalogue holds the
 * type, so 1 or 2, and version 1 never with a type outside its two.
 */
function buildTestPayload(
  payloadVersion: number,
  { type, ...options }: TestPayloadOptions,
) {
  return payloadVersion === 1 &&
    (type === "feedback.created" || type === "feedback.status_changed")
    ? buildWebhookEventPayload(buildTestWebhookEventInput({ type, ...options }))
    : buildWebhookEventPayloadVersion2(
        buildTestWebhookEventVersion2Input({ type, ...options }),
      );
}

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

type SendWebhookTestEventInput = {
  endpointId: string;
  /** The endpoint's first registered type when omitted. */
  type?: WebhookEventType;
} & WebhookManager;

/**
 * Sends a sample Webhook event of the chosen type to an endpoint, Disabled or
 * not, for a Member or an API token. A Member may pick any type of the
 * endpoint's Payload version, to preview one before registering it; an API
 * token only a type the endpoint is registered for. Builds the payload on the
 * fictitious Feedback with the real builder of that version,
 * stores it as a test Webhook event with one test Delivery, and runs its one
 * Attempt in test mode, which never touches the endpoint's health nor sends
 * an email. No internal start event: the durable Delivery function never sees
 * a test Delivery.
 *
 * Throws `WebhookAttemptSigningError` when the Attempt cannot be signed.
 */
export async function sendWebhookTestEvent(
  { endpointId, type: requestedType, ...manager }: SendWebhookTestEventInput,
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
    { endpointId, ...manager },
    endpointStore,
  );
  await requireWebhooksFeature(endpoint.organizationId, hasWebhooksFeature);
  requireWebhooksConfigured(isConfigured);
  // An endpoint always has at least one type: creation and edits require one.
  const type = requestedType ?? (endpoint.eventTypes[0] as WebhookEventType);
  if ("apiToken" in manager && !endpoint.eventTypes.includes(type)) {
    throw new WebhookTestEventTypeNotRegisteredError(type);
  }
  requirePayloadVersionEventTypes(endpoint.payloadVersion, [type]);

  const occurredAt = now();
  const publicId = generateId();
  const payload = buildTestPayload(endpoint.payloadVersion, {
    type,
    id: publicId,
    organizationId: endpoint.organizationId,
    baseUrl,
    now: occurredAt,
  });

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
