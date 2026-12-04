import { Webhook } from "standardwebhooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { generateSigningSecret } from "./generate-signing-secret";
import { signWebhookRequest } from "./sign-webhook-request";

const HOUR = 60 * 60 * 1000;
const now = new Date("2026-12-04T10:00:00Z");
const at = (ms: number) => new Date(now.getTime() + ms);

const body = JSON.stringify({ id: "evt_abc", type: "feedback.created" });
const webhookEventId = "evt_abc";

const oldSecret = {
  id: "old",
  createdAt: at(-48 * HOUR),
  expiresAt: at(12 * HOUR),
  secret: generateSigningSecret(),
};
const newSecret = {
  id: "new",
  createdAt: at(-12 * HOUR),
  expiresAt: null,
  secret: generateSigningSecret(),
};

function sign(secrets: (typeof oldSecret | typeof newSecret)[]) {
  const headers = signWebhookRequest({
    body,
    webhookEventId,
    timestamp: now,
    secrets,
  });
  if (!headers) throw new Error("expected headers");
  return headers;
}

describe("signWebhookRequest", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("produces headers standardwebhooks accepts with the body", () => {
    const headers = sign([newSecret]);

    expect(headers["webhook-id"]).toBe(webhookEventId);
    expect(headers["webhook-timestamp"]).toBe(
      String(Math.floor(now.getTime() / 1000)),
    );
    expect(new Webhook(newSecret.secret).verify(body, headers)).toEqual(
      JSON.parse(body),
    );
  });

  it("signs with each valid secret, newest first, accepted with either", () => {
    const headers = sign([oldSecret, newSecret]);
    const signatures = headers["webhook-signature"].split(" ");

    expect(signatures).toHaveLength(2);
    expect(signatures[0]).toBe(sign([newSecret])["webhook-signature"]);
    expect(() =>
      new Webhook(oldSecret.secret).verify(body, headers),
    ).not.toThrow();
    expect(() =>
      new Webhook(newSecret.secret).verify(body, headers),
    ).not.toThrow();
  });

  it("is rejected outside the 5 minute tolerance", () => {
    const headers = sign([newSecret]);
    vi.setSystemTime(at(6 * 60 * 1000));

    expect(() => new Webhook(newSecret.secret).verify(body, headers)).toThrow();
  });

  it("is rejected with a modified body", () => {
    const headers = sign([newSecret]);

    expect(() =>
      new Webhook(newSecret.secret).verify(`${body} `, headers),
    ).toThrow();
  });

  it("signs nothing with an expired secret", () => {
    const expired = { ...oldSecret, expiresAt: at(-1) };

    expect(
      sign([expired, newSecret])["webhook-signature"].split(" "),
    ).toHaveLength(1);
    expect(
      signWebhookRequest({
        body,
        webhookEventId,
        timestamp: now,
        secrets: [expired],
      }),
    ).toBeNull();
  });
});
