import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/server/errors/domain-errors";
import { WebhooksFeatureUnavailableError } from "../_helpers/webhook-refusal-errors";
import { describe, expect, it } from "vitest";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { disableWebhookEndpoint } from "./disable-webhook-endpoint";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];
const users = [
  { id: "owner_1", name: "Olivia Owner" },
  { id: "admin_1", name: "Adam Admin" },
];

const NOW = new Date(Date.UTC(2026, 11, 4, 12));
const FAILING_SINCE = new Date(Date.UTC(2026, 11, 2));

function setup() {
  return inMemoryWebhookEndpointStore({
    members,
    users,
    endpoints: [
      buildStoredWebhookEndpoint({
        id: "endpoint_active",
        failingSince: FAILING_SINCE,
        failureEmailSent: true,
      }),
      buildStoredWebhookEndpoint({
        id: "endpoint_disabled",
        disabledAt: FAILING_SINCE,
        disabledCause: "faster_fixes",
      }),
    ],
    signingSecrets: [
      {
        id: "secret_1",
        endpointId: "endpoint_active",
        secretEncrypted: "encrypted:secret_1",
        createdAt: FAILING_SINCE,
        expiresAt: null,
      },
    ],
  });
}

const allowed = {
  now: () => NOW,
  hasWebhooksFeature: () => Promise.resolve(true),
};

describe("disableWebhookEndpoint", () => {
  it.each([
    ["owner_1", "Olivia Owner"],
    ["admin_1", "Adam Admin"],
  ])(
    "lets %s disable the endpoint with the member cause, the User and the date",
    async (userId, name) => {
      const { store } = setup();

      await expect(
        disableWebhookEndpoint(
          { endpointId: "endpoint_active", userId },
          { store, ...allowed },
        ),
      ).resolves.toEqual({ id: "endpoint_active" });

      await expect(
        store.findEndpoint("endpoint_active"),
      ).resolves.toMatchObject({
        disabledAt: NOW,
        disabledCause: "member",
        disabledBy: { id: userId, name },
      });
    },
  );

  it("leaves the Signing secret and the health fields untouched", async () => {
    const { store, signingSecrets } = setup();
    const before = structuredClone(signingSecrets);

    await disableWebhookEndpoint(
      { endpointId: "endpoint_active", userId: "owner_1" },
      { store, ...allowed },
    );

    expect(signingSecrets).toEqual(before);
    await expect(store.findEndpoint("endpoint_active")).resolves.toMatchObject({
      failingSince: FAILING_SINCE,
      failureEmailSent: true,
    });
  });

  it("refuses an endpoint already Disabled, whoever disabled it", async () => {
    const { store } = setup();

    await expect(
      disableWebhookEndpoint(
        { endpointId: "endpoint_disabled", userId: "owner_1" },
        { store, ...allowed },
      ),
    ).rejects.toThrow(ConflictError);
    await expect(
      store.findEndpoint("endpoint_disabled"),
    ).resolves.toMatchObject({ disabledCause: "faster_fixes" });
  });

  it("refuses on a Plan without webhooks", async () => {
    const { store } = setup();

    await expect(
      disableWebhookEndpoint(
        { endpointId: "endpoint_active", userId: "owner_1" },
        { store, ...allowed, hasWebhooksFeature: () => Promise.resolve(false) },
      ),
    ).rejects.toThrow(new WebhooksFeatureUnavailableError());
    await expect(store.findEndpoint("endpoint_active")).resolves.toMatchObject({
      disabledAt: null,
    });
  });

  it("refuses a member of the endpoint's Organization", async () => {
    const { store } = setup();

    await expect(
      disableWebhookEndpoint(
        { endpointId: "endpoint_active", userId: "member_1" },
        { store, ...allowed },
      ),
    ).rejects.toThrow(new ForbiddenError("Access denied."));
  });

  it.each([
    ["a non-member", "stranger", "endpoint_active"],
    ["an owner of another Organization", "owner_2", "endpoint_active"],
    ["an unknown id", "owner_1", "endpoint_missing"],
  ])("answers %s as not found", async (_, userId, endpointId) => {
    const { store } = setup();

    await expect(
      disableWebhookEndpoint({ endpointId, userId }, { store, ...allowed }),
    ).rejects.toThrow(new NotFoundError("Endpoint not found."));
  });
});
