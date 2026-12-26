import { vi } from "vitest";

import type { Mailer, MailOptions } from "@/lib/mailer/types";

/** A mailer that records what it was asked to send. `send` is a `vi.fn`, so a test can make it fail. */
export function collectingMailer(sent: MailOptions[] = []) {
  const send = vi.fn((options: MailOptions) => {
    sent.push(options);
    return Promise.resolve({ success: true, message: "sent" });
  });
  const mail: Mailer = { emails: { send } };

  return { mail, sent };
}
