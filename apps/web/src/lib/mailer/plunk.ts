import "server-only";

import type {
  Contact,
  CreateContactOptions,
  EmailResponse,
  Mailer,
  MailOptions,
} from "./types";
import { EmailError } from "./types";

type PlunkEmailResponse = {
  success: boolean;
  emails: Array<{
    contact: {
      id: string;
      email: string;
    };
    email: string;
  }>;
  timestamp: string;
};

export class PlunkMailer implements Mailer {
  private apiKey: string;
  private baseUrl = "https://next-api.useplunk.com";

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  public emails = {
    send: async (options: MailOptions): Promise<EmailResponse> => {
      // Plunk requires body to be provided
      if (!options.body) {
        throw new EmailError("Email body is required", "MISSING_BODY");
      }

      const payload = {
        to: options.to,
        subject: options.subject,
        body: options.body,
        ...(options.from && { from: options.from }),
        ...(options.replyTo && { reply: options.replyTo }),
        ...(options.headers && { headers: options.headers }),
      };

      try {
        const response = await fetch(`${this.baseUrl}/v1/send`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          let errorData: Record<string, unknown> = {};
          try {
            errorData = (await response.json()) as Record<string, unknown>;
          } catch {
            // Failed to parse error response
          }
          const errorMessage =
            typeof errorData.message === "string" && errorData.message !== ""
              ? errorData.message
              : `HTTP ${response.status}: ${response.statusText}`;
          throw new EmailError(
            errorMessage,
            typeof errorData.code === "string"
              ? errorData.code
              : String(response.status),
          );
        }

        const data = (await response.json()) as PlunkEmailResponse;

        return {
          success: true,
          message: "Email sent successfully",
          data,
        };
      } catch (error) {
        if (error instanceof EmailError) {
          throw error;
        }
        const message =
          error instanceof Error ? error.message : "Failed to send email";
        const code =
          error instanceof Error && "code" in error
            ? (error.code as string)
            : undefined;
        throw new EmailError(message, code);
      }
    },
  };

  public contacts = {
    create: async (options: CreateContactOptions): Promise<Contact> => {
      try {
        const payload = {
          email: options.email,
          subscribed: options.subscribed,
          ...(options.data && { data: options.data }),
        };

        const response = await fetch(`${this.baseUrl}/v1/contacts`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          let errorData: Record<string, unknown> = {};
          try {
            errorData = (await response.json()) as Record<string, unknown>;
          } catch {
            // Failed to parse error response
          }
          const errorMessage =
            typeof errorData.message === "string" && errorData.message !== ""
              ? errorData.message
              : `HTTP ${response.status}: ${response.statusText}`;
          throw new EmailError(
            errorMessage,
            typeof errorData.code === "string"
              ? errorData.code
              : String(response.status),
          );
        }

        const contact = (await response.json()) as Contact;
        return contact;
      } catch (error) {
        if (error instanceof EmailError) {
          throw error;
        }
        const message =
          error instanceof Error ? error.message : "Failed to create contact";
        throw new EmailError(message);
      }
    },

    // Plunk has no segment equivalent: contacts are targeted through triggers
    // and campaigns instead. Fail loudly rather than silently dropping the call
    // if the mailer provider is ever switched back to Plunk.
    addToSegment: async (): Promise<void> => {
      throw new EmailError(
        "Plunk does not support segments",
        "UNSUPPORTED_OPERATION",
      );
    },
  };
}
