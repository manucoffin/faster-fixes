import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ConsoleMailer } from "./console";

const options = {
  from: "sender@example.com",
  to: "recipient@example.com",
  subject: "Verification",
  body: "<p>Verify your email</p>",
  text: "Verify your email: http://localhost:3000/verify?token=abc",
};

const PREVIEW_BASE_URL = "http://localhost:3000/dev/emails";

let directory: string;
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "console-mailer-"));
});
afterEach(() => rm(directory, { recursive: true, force: true }));

it("prints the envelope and the plain-text part, links kept whole", async () => {
  const print = vi.fn();
  await new ConsoleMailer(directory, PREVIEW_BASE_URL, print).emails.send({
    ...options,
    replyTo: "member@example.com",
    attachments: [{ name: "note.txt", content: "aGVsbG8=" }],
  });
  const output = String(print.mock.lastCall?.[0]);
  for (const line of [
    "From:     sender@example.com",
    "To:       recipient@example.com",
    "Reply-To: member@example.com",
    "Subject:  Verification",
    "Attached: note.txt",
    options.text,
  ]) {
    expect(output).toContain(line);
  }
});

it("saves the HTML body under a preview link served by the dev server", async () => {
  const print = vi.fn();
  const result = await new ConsoleMailer(
    directory,
    PREVIEW_BASE_URL,
    print,
  ).emails.send(options);
  const preview = String(print.mock.lastCall?.[0]).match(
    /Preview: +(\S+)/,
  )?.[1];
  expect(preview).toMatch(new RegExp(`^${PREVIEW_BASE_URL}/[\\w-]+\\.html$`));
  expect(result).toEqual({
    success: true,
    message: "Email printed to the console",
    data: { preview },
  });
  const fileName = String(preview).slice(PREVIEW_BASE_URL.length + 1);
  expect(await readFile(join(directory, fileName), "utf8")).toBe(options.body);
});

it("derives the plain text from the HTML when the email has none", async () => {
  const print = vi.fn();
  await new ConsoleMailer(directory, PREVIEW_BASE_URL, print).emails.send({
    ...options,
    body: '<p>Verify</p><a href="http://localhost:3000/verify?token=abc">Open</a>',
    text: undefined,
  });
  expect(String(print.mock.lastCall?.[0])).toContain(
    "http://localhost:3000/verify?token=abc",
  );
});

it("rejects missing bodies and provider-specific templates", async () => {
  const print = vi.fn();
  const mailer = new ConsoleMailer(directory, PREVIEW_BASE_URL, print);
  for (const invalid of [{ body: undefined }, { templateId: "template" }]) {
    await expect(
      mailer.emails.send({ ...options, ...invalid }),
    ).rejects.toMatchObject({ code: "MISSING_BODY" });
  }
  expect(print).not.toHaveBeenCalled();
});
