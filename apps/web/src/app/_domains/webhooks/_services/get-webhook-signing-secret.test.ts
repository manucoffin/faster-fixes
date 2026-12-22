import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
} from "./_in-memory-webhook-endpoint-store";
import { listWebhookEndpoints } from "./list-webhook-endpoints";
import { getWebhookSigningSecret } from "./get-webhook-signing-secret";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const T0 = new Date(Date.UTC(2026, 11, 1, 12));
const IN_OVERLAP = new Date(Date.UTC(2026, 11, 2, 0));
const DURING_OVERLAP = new Date(Date.UTC(2026, 11, 1, 18));
const AFTER_OVERLAP = new Date(Date.UTC(2026, 11, 2, 1));

const token = (
  overrides: { organizationId?: string; coversEveryProject?: boolean } = {},
) => ({
  apiToken: {
    id: "token_1",
    name: "Release bot",
    organizationId: "org_1",
    coversEveryProject: true,
    ...overrides,
  },
});

// Reversible and visibly not the plain value, so a test can tell both apart.
const cipher = {
  encrypt: (plain: string) => `encrypted:${plain}`,
  decrypt: (payload: string) => payload.replace(/^encrypted:/, ""),
};

function setup() {
  return inMemoryWebhookEndpointStore({
    members,
    endpoints: [buildStoredWebhookEndpoint({ id: "endpoint_1" })],
    signingSecrets: [
      {
        id: "secret_previous",
        endpointId: "endpoint_1",
        secretEncrypted: "encrypted:whsec_previous",
        createdAt: T0,
        expiresAt: IN_OVERLAP,
      },
      {
        id: "secret_current",
        endpointId: "endpoint_1",
        secretEncrypted: "encrypted:whsec_current",
        createdAt: T0,
        expiresAt: null,
      },
    ],
  });
}

describe("getWebhookSigningSecret", () => {
  it.each(["owner_1", "admin_1"])(
    "reveals the current secret to %s, never the previous one",
    async (userId) => {
      const { store } = setup();

      await expect(
        getWebhookSigningSecret(
          { endpointId: "endpoint_1", userId },
          { store, cipher, isConfigured: true, now: () => DURING_OVERLAP },
        ),
      ).resolves.toEqual({
        signingSecret: "whsec_current",
        previousExpiresAt: IN_OVERLAP,
      });
    },
  );

  it("reads no previous expiry once the overlap is over", async () => {
    const { store } = setup();

    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        { store, cipher, isConfigured: true, now: () => AFTER_OVERLAP },
      ),
    ).resolves.toEqual({
      signingSecret: "whsec_current",
      previousExpiresAt: null,
    });
  });

  it("reveals the current secret to a token of the Organization covering every Project", async () => {
    const { store } = setup();

    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token() },
        { store, cipher, isConfigured: true, now: () => DURING_OVERLAP },
      ),
    ).resolves.toEqual({
      signingSecret: "whsec_current",
      previousExpiresAt: IN_OVERLAP,
    });
  });

  it("refuses a restricted token, and answers a token of another Organization as not found", async () => {
    const { store } = setup();
    const dependencies = { store, cipher, isConfigured: true };

    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token({ coversEveryProject: false }) },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token({ organizationId: "org_2" }) },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("refuses a member, and answers a non-member or a missing endpoint as not found", async () => {
    const { store } = setup();
    const dependencies = { store, cipher, isConfigured: true };

    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "member_1" },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_2" },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      getWebhookSigningSecret(
        { endpointId: "missing", userId: "owner_1" },
        dependencies,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("is refused while the encryption key is missing", async () => {
    const { store } = setup();

    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        { store, cipher, isConfigured: false },
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
  });

  it("is the only read that carries the value: the list does not", async () => {
    const { store } = setup();

    const list = await listWebhookEndpoints(
      { organizationId: "org_1", userId: "owner_1" },
      { store, isCloud: true, isConfigured: true },
    );
    expect(JSON.stringify(list)).not.toContain("whsec_");
  });
});
