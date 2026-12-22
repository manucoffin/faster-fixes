import type { Mailer, MailOptions } from "@/lib/mailer/types";
import type { prisma } from "@workspace/db";
import { vi } from "vitest";

type EndpointState = {
  disabledAt?: Date | null;
  disabledCause?: string | null;
  failingSince?: Date | null;
  payloadVersion?: number;
};

/**
 * A database holding one Webhook endpoint, or none once deleted, and a mailer
 * recording what it sent, for the two endpoint health email services.
 */
export function fakeWebhookEndpointEmailWorld(endpoint: EndpointState | null) {
  const sent: MailOptions[] = [];
  const findUnique = vi.fn().mockResolvedValue(
    endpoint && {
      id: "endpoint_1",
      url: "https://hooks.acme.test/faster-fixes",
      description: "Support desk",
      disabledAt: null,
      disabledCause: null,
      failingSince: null,
      payloadVersion: 1,
      ...endpoint,
      organization: {
        members: [
          { user: { email: "Ada@acme.test" } },
          { user: { email: "grace@acme.test" } },
          { user: { email: "ada@acme.test " } },
        ],
      },
    },
  );
  const fake: unknown = { webhookEndpoint: { findUnique } };
  const mail: Mailer = {
    emails: {
      send: (options) => {
        sent.push(options);
        return Promise.resolve({ success: true, message: "sent" });
      },
    },
  };
  return { db: fake as typeof prisma, mail, sent, findUnique };
}
