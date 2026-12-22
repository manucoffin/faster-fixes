import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
} from "@/server/errors/domain-errors";
import { describe, expect, it } from "vitest";
import { WebhooksCoverageRequiredError } from "../_helpers/webhooks-coverage-required-error";
import { SIGNING_SECRET_PREFIX } from "../_helpers/webhook-limits";
import {
  buildStoredWebhookEndpoint,
  inMemoryWebhookEndpointStore,
  type StoredSigningSecret,
} from "./_in-memory-webhook-endpoint-store";
import { getWebhookEndpoint } from "./get-webhook-endpoint";
import { getWebhookSigningSecret } from "./get-webhook-signing-secret";
import { rotateWebhookSigningSecret } from "./rotate-webhook-signing-secret";

const members = [
  { organizationId: "org_1", userId: "owner_1", role: "owner" },
  { organizationId: "org_1", userId: "admin_1", role: "admin" },
  { organizationId: "org_1", userId: "member_1", role: "member" },
  { organizationId: "org_2", userId: "owner_2", role: "owner" },
];

const HOUR = 60 * 60 * 1000;
const T0 = new Date(Date.UTC(2026, 11, 1, 12));
const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);

// Reversible and visibly not the plain value, so a test can tell both apart.
const cipher = {
  encrypt: (plain: string) => `encrypted:${plain}`,
  decrypt: (payload: string) => payload.replace(/^encrypted:/, ""),
};

function setup(
  signingSecrets: StoredSigningSecret[] = [
    {
      id: "secret_1",
      endpointId: "endpoint_1",
      secretEncrypted: "encrypted:whsec_first",
      createdAt: T0,
      expiresAt: null,
    },
  ],
) {
  return inMemoryWebhookEndpointStore({
    members,
    endpoints: [buildStoredWebhookEndpoint({ id: "endpoint_1" })],
    signingSecrets,
  });
}

const allowed = (hours: number) => ({
  now: () => at(hours),
  hasWebhooksFeature: () => Promise.resolve(true),
  cipher,
  isConfigured: true,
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

describe("rotateWebhookSigningSecret", () => {
  it("lets a token of the Organization covering every Project rotate", async () => {
    const { store, signingSecrets } = setup();

    const rotated = await rotateWebhookSigningSecret(
      { endpointId: "endpoint_1", ...token() },
      { store, ...allowed(1) },
    );

    expect(rotated.previousExpiresAt).toEqual(at(25));
    expect(signingSecrets.at(-1)).toEqual(
      expect.objectContaining({
        secretEncrypted: `encrypted:${rotated.signingSecret}`,
        expiresAt: null,
      }),
    );
  });

  it("refuses a restricted token, and answers a token of another Organization as not found", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      rotateWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token({ coversEveryProject: false }) },
        { store, ...allowed(1) },
      ),
    ).rejects.toBeInstanceOf(WebhooksCoverageRequiredError);
    await expect(
      rotateWebhookSigningSecret(
        { endpointId: "endpoint_1", ...token({ organizationId: "org_2" }) },
        { store, ...allowed(1) },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(signingSecrets).toHaveLength(1);
  });

  it.each(["owner_1", "admin_1"])(
    "lets %s rotate: the previous secret expires in 24 hours and a new one is current",
    async (userId) => {
      const { store, signingSecrets } = setup();

      const rotated = await rotateWebhookSigningSecret(
        { endpointId: "endpoint_1", userId },
        { store, ...allowed(1) },
      );

      expect(rotated.signingSecret.startsWith(SIGNING_SECRET_PREFIX)).toBe(
        true,
      );
      expect(rotated.previousExpiresAt).toEqual(at(25));
      expect(signingSecrets).toEqual([
        expect.objectContaining({ id: "secret_1", expiresAt: at(25) }),
        expect.objectContaining({
          secretEncrypted: `encrypted:${rotated.signingSecret}`,
          createdAt: at(1),
          expiresAt: null,
        }),
      ]);
    },
  );

  it("reveals the new secret afterwards, and the read shows the previous one's expiry only", async () => {
    const { store } = setup();

    const rotated = await rotateWebhookSigningSecret(
      { endpointId: "endpoint_1", userId: "owner_1" },
      { store, ...allowed(1) },
    );

    await expect(
      getWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        { store, cipher, isConfigured: true, now: () => at(2) },
      ),
    ).resolves.toEqual({
      signingSecret: rotated.signingSecret,
      previousExpiresAt: at(25),
    });

    const read = await getWebhookEndpoint(
      { endpointId: "endpoint_1", userId: "owner_1" },
      { store, now: () => at(2) },
    );
    expect(read.signingSecret).toEqual({ previousExpiresAt: at(25) });
    expect(JSON.stringify(read)).not.toContain("whsec_");
  });

  it("drops the oldest secret on a second rotation inside the overlap and restarts the 24 hours", async () => {
    const { store, signingSecrets } = setup();

    const first = await rotateWebhookSigningSecret(
      { endpointId: "endpoint_1", userId: "owner_1" },
      { store, ...allowed(1) },
    );
    const second = await rotateWebhookSigningSecret(
      { endpointId: "endpoint_1", userId: "owner_1" },
      { store, ...allowed(5) },
    );

    expect(second.previousExpiresAt).toEqual(at(29));
    expect(signingSecrets).toEqual([
      expect.objectContaining({
        secretEncrypted: `encrypted:${first.signingSecret}`,
        expiresAt: at(29),
      }),
      expect.objectContaining({
        secretEncrypted: `encrypted:${second.signingSecret}`,
        expiresAt: null,
      }),
    ]);
  });

  it("removes a previous secret past its expiry at the next rotation", async () => {
    const { store, signingSecrets } = setup([
      {
        id: "secret_old",
        endpointId: "endpoint_1",
        secretEncrypted: "encrypted:whsec_old",
        createdAt: T0,
        expiresAt: at(24),
      },
      {
        id: "secret_current",
        endpointId: "endpoint_1",
        secretEncrypted: "encrypted:whsec_current",
        createdAt: at(0),
        expiresAt: null,
      },
    ]);

    await rotateWebhookSigningSecret(
      { endpointId: "endpoint_1", userId: "owner_1" },
      { store, ...allowed(48) },
    );

    expect(signingSecrets.map((secret) => secret.id)).toEqual([
      "secret_current",
      expect.any(String),
    ]);
  });

  it("refuses a member, and answers a non-member or a missing endpoint as not found", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      rotateWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "member_1" },
        { store, ...allowed(1) },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      rotateWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_2" },
        { store, ...allowed(1) },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      rotateWebhookSigningSecret(
        { endpointId: "missing", userId: "owner_1" },
        { store, ...allowed(1) },
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(signingSecrets).toHaveLength(1);
  });

  it("is refused on a Plan without webhooks", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      rotateWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        {
          store,
          ...allowed(1),
          hasWebhooksFeature: () => Promise.resolve(false),
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(signingSecrets).toHaveLength(1);
  });

  it("is refused while the encryption key is missing", async () => {
    const { store, signingSecrets } = setup();

    await expect(
      rotateWebhookSigningSecret(
        { endpointId: "endpoint_1", userId: "owner_1" },
        { store, ...allowed(1), isConfigured: false },
      ),
    ).rejects.toBeInstanceOf(PreconditionFailedError);
    expect(signingSecrets).toHaveLength(1);
  });
});
