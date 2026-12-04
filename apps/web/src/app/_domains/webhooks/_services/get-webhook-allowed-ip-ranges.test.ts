import { afterEach, describe, expect, it, vi } from "vitest";
import { getWebhookAllowedIpRanges } from "./get-webhook-allowed-ip-ranges";

describe("getWebhookAllowedIpRanges", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reads WEBHOOK_ALLOWED_IP_RANGES", () => {
    vi.stubEnv("WEBHOOK_ALLOWED_IP_RANGES", "10.0.0.0/8");
    expect(getWebhookAllowedIpRanges()).toHaveLength(1);
  });

  it("returns no range when the variable is unset", () => {
    vi.stubEnv("WEBHOOK_ALLOWED_IP_RANGES", undefined);
    expect(getWebhookAllowedIpRanges()).toEqual([]);
  });

  it("logs and ignores an invalid entry", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(getWebhookAllowedIpRanges("10.0.0.0/8,intranet")).toHaveLength(1);
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('"intranet"');
  });
});
