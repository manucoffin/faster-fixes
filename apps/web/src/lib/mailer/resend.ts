import "server-only";

import { Resend } from "resend";

import { isDevelopment } from "@/utils/environment/env";

import type {
  AddContactToSegmentOptions,
  Contact,
  CreateContactOptions,
  EmailResponse,
  Mailer,
  MailOptions,
} from "./types";
import { EmailError } from "./types";

const DEV_TEST_EMAIL = "delivered@resend.dev";

export class ResendMailer implements Mailer {
  private client: Resend;

  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }

  public emails = {
    send: async (options: MailOptions): Promise<EmailResponse> => {
      if (!options.body) {
        throw new EmailError("Email body is required", "MISSING_BODY");
      }

      const to = isDevelopment() ? DEV_TEST_EMAIL : options.to;

      const { data, error } = await this.client.emails.send({
        from: options.from,
        to,
        subject: options.subject,
        html: options.body,
        ...(options.text && { text: options.text }),
        ...(options.replyTo && { replyTo: options.replyTo }),
        ...(options.headers && { headers: options.headers }),
      });
      if (error) {
        throw new EmailError(error.message, error.name);
      }

      return {
        success: true,
        message: "Email sent successfully",
        data,
      };
    },
  };

  public contacts = {
    create: async (options: CreateContactOptions): Promise<Contact> => {
      const { data, error } = await this.client.contacts.create({
        email: options.email,
        unsubscribed: !options.subscribed,
      });

      if (error) {
        throw new EmailError(error.message, error.name);
      }

      return {
        id: data.id,
        email: options.email,
        subscribed: options.subscribed,
        data: options.data ?? {},
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    },

    addToSegment: async (
      options: AddContactToSegmentOptions,
    ): Promise<void> => {
      const identifier = getContactIdentifier(options);

      const { error } = await this.client.contacts.segments.add({
        ...("id" in identifier ? { contactId: identifier.id } : identifier),
        segmentId: options.segmentId,
      });

      if (error) {
        throw new EmailError(error.message, error.name);
      }
    },
  };
}

function getContactIdentifier(options: {
  id?: string;
  email?: string;
}): { id: string } | { email: string } {
  if (options.id) {
    return { id: options.id };
  }
  if (options.email) {
    return { email: options.email };
  }
  throw new EmailError(
    "Either id or email must be provided",
    "MISSING_IDENTIFIER",
  );
}
