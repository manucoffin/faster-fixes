import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PlunkMailer } from "./plunk";

const options = {
  from: "noreply@example.com",
  to: "reviewer@example.com",
  subject: "A new Reply",
  body: "<p>Hello</p>",
};

const fetchMock = vi.fn(
  async (_url: string, _init: RequestInit) =>
    new Response(JSON.stringify({ success: true, emails: [], timestamp: "" })),
);
beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

function sentPayload() {
  const body = fetchMock.mock.lastCall?.[1].body;
  if (typeof body !== "string") {
    throw new Error("Plunk was not sent a JSON body");
  }
  return JSON.parse(body) as Record<string, unknown>;
}

it("hands the reply address and the headers to Plunk", async () => {
  const mailer = new PlunkMailer("sk_test");
  await mailer.emails.send({
    ...options,
    replyTo: "member@example.com",
    headers: { "List-Unsubscribe": "<https://example.com/stop/abc>" },
    text: "Hello",
  });

  expect(sentPayload()).toEqual({
    ...options,
    reply: "member@example.com",
    headers: { "List-Unsubscribe": "<https://example.com/stop/abc>" },
  });
});

it("sends an email without them exactly as before", async () => {
  const mailer = new PlunkMailer("sk_test");
  await mailer.emails.send(options);

  expect(sentPayload()).toEqual(options);
});
