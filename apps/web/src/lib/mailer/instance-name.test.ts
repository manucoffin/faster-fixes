import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildReviewerSenderName,
  formatInstanceSender,
  formatReviewerSender,
  getInstanceName,
} from "./instance-name";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getInstanceName", () => {
  it("defaults to Faster Fixes", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    expect(getInstanceName()).toBe("Faster Fixes");
  });

  it("uses the configured instance name", () => {
    vi.stubEnv("INSTANCE_NAME", "  Acme Review  ");
    expect(getInstanceName()).toBe("Acme Review");
  });
});

describe("buildReviewerSenderName", () => {
  it("names the Organization via the default instance name", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    expect(buildReviewerSenderName("Acme")).toBe("Acme via Faster Fixes");
  });

  it("names the Organization via the configured instance name", () => {
    vi.stubEnv("INSTANCE_NAME", "Studio Feedback");
    expect(buildReviewerSenderName("Acme")).toBe("Acme via Studio Feedback");
  });

  it("removes quotes, backslashes and line breaks from the Organization name", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    expect(buildReviewerSenderName('Acme "Best"\\\r\nBcc: x@example.com')).toBe(
      "Acme Best Bcc: x@example.com via Faster Fixes",
    );
  });

  it("cleans the configured instance name too", () => {
    vi.stubEnv("INSTANCE_NAME", 'Evil"\nBcc: x');
    expect(buildReviewerSenderName("Acme")).toBe("Acme via Evil Bcc: x");
  });

  it("falls back to the instance name when nothing of the Organization name is left", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    expect(buildReviewerSenderName('"\n"')).toBe("Faster Fixes");
  });
});

describe("formatReviewerSender", () => {
  it("quotes the display name in front of the no-reply address", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    expect(formatReviewerSender("Acme, Inc.", "noreply@example.com")).toBe(
      '"Acme, Inc. via Faster Fixes" <noreply@example.com>',
    );
  });

  it("keeps only the address of a full sender", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    expect(
      formatReviewerSender("Acme", "FasterFixes <support@example.com>"),
    ).toBe('"Acme via Faster Fixes" <support@example.com>');
  });

  it("produces a single header line whatever the Organization name", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    const sender = formatReviewerSender(
      'Acme"\r\nReply-To: a@b.c',
      "noreply@example.com",
    );
    expect(sender).not.toMatch(/[\r\n]/);
    expect(sender.match(/"/g)).toHaveLength(2);
  });
});

describe("formatInstanceSender", () => {
  it("signs with the plain instance name", () => {
    vi.stubEnv("INSTANCE_NAME", "");
    expect(formatInstanceSender("Team <noreply@example.com>")).toBe(
      '"Faster Fixes" <noreply@example.com>',
    );
  });

  it("signs with the configured instance name", () => {
    vi.stubEnv("INSTANCE_NAME", "Acme Feedback");
    expect(formatInstanceSender("noreply@example.com")).toBe(
      '"Acme Feedback" <noreply@example.com>',
    );
  });
});
