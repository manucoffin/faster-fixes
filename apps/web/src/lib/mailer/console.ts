import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { toPlainText } from "@react-email/render";

import type { Mailer, MailOptions } from "./types";
import { EmailError } from "./types";

export const EMAIL_PREVIEW_DIRECTORY = join(tmpdir(), "faster-fixes-emails");

const RULE = "─".repeat(40);

export class ConsoleMailer implements Mailer {
  constructor(
    private directory: string,
    private previewBaseUrl: string,
    private print: (message: string) => void = console.info,
  ) {}

  public emails = {
    send: async (options: MailOptions) => {
      if (!options.body || options.templateId) {
        throw new EmailError(
          "The console mailer requires a rendered email body and does not support provider templates",
          "MISSING_BODY",
        );
      }

      await mkdir(this.directory, { recursive: true });
      const fileName = `${String(Date.now())}-${randomUUID().slice(0, 8)}.html`;
      await writeFile(join(this.directory, fileName), options.body);
      const preview = `${this.previewBaseUrl}/${fileName}`;

      const attachments = options.attachments?.map(({ name }) => name);
      this.print(
        [
          `── Email ${RULE}`,
          `From:     ${options.from}`,
          `To:       ${options.to}`,
          ...(options.replyTo ? [`Reply-To: ${options.replyTo}`] : []),
          `Subject:  ${options.subject}`,
          ...(attachments?.length
            ? [`Attached: ${attachments.join(", ")}`]
            : []),
          `Preview:  ${preview}`,
          "",
          // Most senders pass HTML only, and its links are what a developer clicks
          options.text ?? toPlainText(options.body),
          RULE,
        ].join("\n"),
      );

      return {
        success: true,
        message: "Email printed to the console",
        data: { preview },
      };
    },
  };
}
