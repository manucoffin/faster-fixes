import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import {
  WebhookPayloadVersionEndedError,
  WebhooksFeatureUnavailableError,
} from "../_helpers/webhook-refusal-errors";
import { describe, expect, it } from "vitest";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { disableWebhookEndpoint } from "./disable-webhook-endpoint";
import { enableWebhookEndpoint } from "./enable-webhook-endpoint";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const DISABLED_AT = new Date(Date.UTC(2026, 11, 3));
const FAILING_SINCE = new Date(Date.UTC(2026, 10, 28));

function setup() {
  return inMemoryWebhookEndpointStore({
    members,
    users: [{ id: "owner_1", name: "Olivia Owner" }],
    endpoints: [
      buildStoredWebhookEndpoint({
        id: "endpoint_by_member",
        disabledAt: DISABLED_AT,
        disabledCause: "member",
        disabledBy: { id: "owner_1", name: "Olivia Owner" },
      }),
      buildStoredWebhookEndpoint({
        id: "endpoint_by_faster_fixes",
        disabledAt: DISABLED_AT,
        disabledCause: "faster_fixes",
        failingSince: FAILING_SINCE,
        failureEmailSent: true,
      }),
      buildStoredWebhookEndpoint({ id: "endpoint_active" }),
    ],
    signingSecrets: [
      {
        id: "secret_1",
        endpointId: "endpoint_by_faster_fixes",
        secretEncrypted: "encrypted:secret_1",
        createdAt: FAILING_SINCE,
        expiresAt: null,
      },
    ],
  });
}

const allowed = {
  hasWebhooksFeature: () => Promise.resolve(true),
  isApiV1Enabled: true,
};

const ACTIVE = {
  disabledAt: null,
  disabledCause: null,
  disabledBy: null,
  failingSince: null,
  failureEmailSent: false,
};

describe("enableWebhookEndpoint", () => {
  it.each(["owner_1", "admin_1"])(
    "lets %s enable an endpoint a member disabled",
    async (userId) => {
      const { store } = setup();

      await expect(
        enableWebhookEndpoint(
          { endpointId: "endpoint_by_member", userId },
          { store, ...allowed },
        ),
      ).resolves.toEqual({ id: "endpoint_by_member" });

      await expect(
        store.findEndpoint("endpoint_by_member"),
      ).resolves.toMatchObject(ACTIVE);
    },
  );

  it("resets the health fields of an endpoint Faster Fixes disabled, and keeps its Signing secret", async () => {
    const { store, signingSecrets } = setup();
    const before = structuredClone(signingSecrets);

    await enableWebhookEndpoint(
      { endpointId: "endpoint_by_faster_fixes", userId: "owner_1" },
      { store, ...allowed },
    );

    await expect(
      store.findEndpoint("endpoint_by_faster_fixes"),
    ).resolves.toMatchObject(ACTIVE);
    expect(signingSecrets).toEqual(before);
  });

  it("refuses a version 1 endpoint while v1 is off, and says to create a version 2 one", async () => {
    const { store } = setup();

    await expect(
      enableWebhookEndpoint(
        { endpointId: "endpoint_by_faster_fixes", userId: "owner_1" },
        { store, ...allowed, isApiV1Enabled: false },
      ),
    ).rejects.toSatisfy(
      (error) =>
        error instanceof ConflictError &&
        error instanceof WebhookPayloadVersionEndedError &&
        error.message ===
          "Payload version 1 has ended. Create a version 2 endpoint instead.",
    );
    await expect(
      store.findEndpoint("endpoint_by_faster_fixes"),
    ).resolves.toMatchObject({ disabledAt: DISABLED_AT });
  });

  it("lets an owner enable a version 1 endpoint once v1 is back on", async () => {
    const { store } = setup();

    await enableWebhookEndpoint(
      { endpointId: "endpoint_by_faster_fixes", userId: "owner_1" },
      { store, ...allowed, isApiV1Enabled: true },
    );

    await expect(
      store.findEndpoint("endpoint_by_faster_fixes"),
    ).resolves.toMatchObject(ACTIVE);
  });

  it("refuses an endpoint that is not Disabled", async () => {
    const { store } = setup();

    await expect(
      enableWebhookEndpoint(
        { endpointId: "endpoint_active", userId: "owner_1" },
        { store, ...allowed },
      ),
    ).rejects.toThrow(ConflictError);
  });

  it("brings back an endpoint disabled through the service", async () => {
    const { store } = setup();
    const ids = { endpointId: "endpoint_active", userId: "owner_1" };

    await disableWebhookEndpoint(ids, {
      store,
      ...allowed,
      now: () => DISABLED_AT,
    });
    await enableWebhookEndpoint(ids, { store, ...allowed });

    await expect(store.findEndpoint("endpoint_active")).resolves.toMatchObject(
      ACTIVE,
    );
  });

  it("refuses on a Plan without webhooks", async () => {
    const { store } = setup();

    await expect(
      enableWebhookEndpoint(
        { endpointId: "endpoint_by_member", userId: "owner_1" },
        { store, hasWebhooksFeature: () => Promise.resolve(false) },
      ),
    ).rejects.toThrow(new WebhooksFeatureUnavailableError());
    await expect(
      store.findEndpoint("endpoint_by_member"),
    ).resolves.toMatchObject({ disabledAt: DISABLED_AT });
  });

  it("refuses a member of the endpoint's Organization", async () => {
    const { store } = setup();

    await expect(
      enableWebhookEndpoint(
        { endpointId: "endpoint_by_member", userId: "member_1" },
        { store, ...allowed },
      ),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it.each([
    ["a non-member", "stranger", "endpoint_by_member"],
    ["an owner of another Organization", "owner_2", "endpoint_by_member"],
    ["an unknown id", "owner_1", "endpoint_missing"],
  ])("answers %s as not found", async (_, userId, endpointId) => {
    const { store } = setup();

    await expect(
      enableWebhookEndpoint({ endpointId, userId }, { store, ...allowed }),
    ).rejects.toThrow(new NotFoundError("Endpoint not found."));
  });
});
