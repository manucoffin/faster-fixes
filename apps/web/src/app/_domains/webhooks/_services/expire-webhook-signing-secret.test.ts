import { ForbiddenError, NotFoundError } from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WebhookPreviousSigningSecretNotFoundError } from "../_helpers/webhook-refusal-errors";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
  type StoredSigningSecret,
} from "./_in-memory-webhook-endpoint-store";
import { expireWebhookSigningSecret } from "./expire-webhook-signing-secret";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const HOUR = 60 * 60 * 1000;
const T0 = new Date(Date.UTC(2026, 11, 1, 12));
const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);

const current: StoredSigningSecret = {
  id: "secret_current",
  endpointId: "endpoint_1",
  secretEncrypted: "encrypted:whsec_current",
  createdAt: at(1),
  expiresAt: null,
};
const previous: StoredSigningSecret = {
  id: "secret_previous",
  endpointId: "endpoint_1",
  secretEncrypted: "encrypted:whsec_previous",
  createdAt: T0,
  expiresAt: at(25),
};

function setup(signingSecrets = [previous, current]) {
  return inMemoryWebhookEndpointStore({
    members,
    endpoints: [buildStoredWebhookEndpoint({ id: "endpoint_1" })],
    signingSecrets,
  });
}

const allowed = (hours: number) => ({
  now: () => at(hours),
  hasWebhooksFeature: () => Promise.resolve(true),
});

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

describe("expireWebhookSigningSecret", () => {
  it("lets a token of the Organization covering every Project drop the previous secret", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token() },
        { store, ...allowed(2) },
      ),
    ).resolves.toEqual({ id: "endpoint_1" });
    expect(signingSecrets.map((secret) => secret.id)).toEqual([
      "secret_current",
    ]);
  });

  it("refuses a restricted token, and answers a token of another Organization as not found", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token({ coversEveryProject: false }) },
        { store, ...allowed(2) },
      ),
    ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token({ organizationId: "org_2" }) },
        { store, ...allowed(2) },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(signingSecrets).toHaveLength(2);
  });

  it.each(["owner_1", "admin_1"])(
    "lets %s drop the previous secret during the overlap, leaving one",
    async (userId) => {
      const { store, signingSecrets } = setup();

      await expect(
        expireWebhookSigningSecret(
          { endpointId: "endpoint_1", userId },
          { store, ...allowed(2) },
        ),
      ).resolves.toEqual({ id: "endpoint_1" });
      expect(signingSecrets.map((secret) => secret.id)).toEqual([
        "secret_current",
      ]);
    },
  );

  it("is refused when no overlap is open", async () => {
    const { store } = setup([current]);

    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        { store, ...allowed(2) },
      ),
    ).rejects.toBeInstanceOf(WebhookPreviousSigningSecretNotFoundError);
  });

  it("is refused once the previous secret is past its expiry", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        { store, ...allowed(26) },
      ),
    ).rejects.toBeInstanceOf(WebhookPreviousSigningSecretNotFoundError);
    expect(signingSecrets).toHaveLength(2);
  });

  it("refuses a member, and answers a non-member as not found", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "member_1" },
        { store, ...allowed(2) },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_2" },
        { store, ...allowed(2) },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(signingSecrets).toHaveLength(2);
  });

  it("is refused on a Plan without webhooks", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      expireWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        {
          store,
          ...allowed(2),
          hasWebhooksFeature: () => Promise.resolve(false),
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(signingSecrets).toHaveLength(2);
  });
});
