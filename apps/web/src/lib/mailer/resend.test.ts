import { beforeEach, expect, it, vi } from "vitest";

import { ResendMailer } from "./resend";

const { send } = vi.hoisted(() => ({
  send: vi.fn(async (_options: Record<string, unknown>) => ({
    data: { id: "email-id" },
    error: null,
  })),
}));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

const options = {
  from: "Acme via Faster Fixes <noreply@example.com>",
  to: "reviewer@example.com",
  subject: "A new Reply",
  body: "<p>Hello</p>",
};

beforeEach(() => send.mockClear());

it("hands the reply address, the headers and the plain-text part to Resend", async () => {
  const mailer = new ResendMailer("re_test");
  await mailer.emails.send({
    ...options,
    replyTo: "member@example.com",
    headers: { "List-Unsubscribe": "<https://example.com/stop/abc>" },
    text: "Hello",
  });

  expect(send.mock.lastCall?.[0]).toEqual({
    from: options.from,
    to: options.to,
    subject: options.subject,
    html: options.body,
    replyTo: "member@example.com",
    headers: { "List-Unsubscribe": "<https://example.com/stop/abc>" },
    text: "Hello",
  });
});

it("sends an email without them exactly as before", async () => {
  const mailer = new ResendMailer("re_test");
  await mailer.emails.send(options);

  expect(send.mock.lastCall?.[0]).toEqual({
    from: options.from,
    to: options.to,
    subject: options.subject,
    html: options.body,
  });
});
