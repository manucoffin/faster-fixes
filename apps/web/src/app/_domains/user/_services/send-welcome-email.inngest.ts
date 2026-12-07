import { mailer } from "@/lib/mailer/client";
import {
  COMMERCIAL_SENDER_EMAIL,
  HAS_COMMERCIAL_SENDER,
} from "@/lib/mailer/constants";
import {
  WelcomeEmail,
  type WelcomeEmailProps,
} from "@/lib/mailer/templates/welcome";
import { inngest } from "@/server/inngest";
import { userEmailVerifiedEvent } from "@/server/inngest/events";
import { render } from "@react-email/components";
import { prisma } from "@workspace/db";
import { createElement } from "react";

export const sendWelcomeEmail = inngest.createFunction(
  {
    id: "send-welcome-email",
    retries: 3,
    // A re-emit of the same verification must not send a second welcome email.
    idempotency: "event.data.userId",
    triggers: [{ event: userEmailVerifiedEvent }],
  },
  async ({ event }) => {
    // The welcome email is the founder writing in person. Self-hosted
    // instances have no named sender and must not send it on their behalf.
    if (!HAS_COMMERCIAL_SENDER) return { skipped: "no_commercial_sender" };

    const { userId } = event.data;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });

    if (!user) return { skipped: "user_not_found" };

    // createElement (not JSX) so this file stays .ts, matching the other
    // Inngest functions in this directory.
    const body = await render(
      createElement<WelcomeEmailProps>(WelcomeEmail, {
        userName: user.name,
      }),
    );

    await mailer.emails.send({
      from: COMMERCIAL_SENDER_EMAIL,
      to: user.email.toLowerCase().trim(),
      subject: "quick question",
      body,
    });

    return { userId };
  },
);
