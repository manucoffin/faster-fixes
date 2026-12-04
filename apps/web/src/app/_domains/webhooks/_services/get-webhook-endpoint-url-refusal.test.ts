import { afterEach, describe, expect, it, vi } from "vitest";
import { parseWebhookAllowedIpRanges } from "../_helpers/webhook-allowed-ip-ranges";
import {
  getWebhookEndpointUrlRefusal,
  WEBHOOK_URL_DNS_TIMEOUT_MS,
} from "./get-webhook-endpoint-url-refusal";

function resolvingTo(...addresses: string[]) {
  return vi.fn(async () => addresses);
}

const publicDns = resolvingTo("93.184.216.34");

const cloud = { isCloud: true, allowedRanges: [], lookupAddresses: publicDns };
const selfHosted = { ...cloud, isCloud: false };

describe("getWebhookEndpointUrlRefusal", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe.each([
    ["the cloud", cloud],
    ["a self-hosted instance", selfHosted],
  ])("on %s", (_, deployment) => {
    it("accepts a public HTTPS URL", async () => {
      expect(
        await getWebhookEndpointUrlRefusal(
          "https://hooks.example.com/faster-fixes",
          deployment,
        ),
      ).toBeNull();
    });

    it.each(["not a url", "example.com/hook", "ftp://example.com/hook", ""])(
      "refuses %j as invalid",
      async (url) => {
        expect(await getWebhookEndpointUrlRefusal(url, deployment)).toBe(
          "invalid",
        );
      },
    );

    it("refuses a URL that carries credentials", async () => {
      expect(
        await getWebhookEndpointUrlRefusal(
          "https://user:secret@hooks.example.com/",
          deployment,
        ),
      ).toBe("credentials");
      expect(
        await getWebhookEndpointUrlRefusal(
          "https://user@hooks.example.com/",
          deployment,
        ),
      ).toBe("credentials");
    });

    it("accepts a query string and any port", async () => {
      expect(
        await getWebhookEndpointUrlRefusal(
          "https://hooks.zapier.com:8443/hooks/catch/123/abc?token=x&y=1",
          deployment,
        ),
      ).toBeNull();
    });

    it("accepts a public IP literal without resolving it", async () => {
      const lookupAddresses = resolvingTo("10.0.0.1");
      expect(
        await getWebhookEndpointUrlRefusal("https://8.8.8.8/hook", {
          ...deployment,
          lookupAddresses,
        }),
      ).toBeNull();
      expect(
        await getWebhookEndpointUrlRefusal(
          "https://[2606:4700:4700::1111]/hook",
          { ...deployment, lookupAddresses },
        ),
      ).toBeNull();
      expect(lookupAddresses).not.toHaveBeenCalled();
    });

    it.each([
      "https://127.0.0.1/hook",
      "https://10.0.0.1/hook",
      "https://192.168.1.10:8080/hook",
      "https://169.254.169.254/latest/meta-data",
      "https://100.64.0.1/hook",
      "https://[::1]/hook",
      "https://[fd00::1]/hook",
      "https://[fe80::1]/hook",
      "https://[::ffff:127.0.0.1]/hook",
      "https://0x7f.1/hook",
    ])("refuses the private or reserved literal in %s", async (url) => {
      expect(await getWebhookEndpointUrlRefusal(url, deployment)).toBe(
        "privateAddress",
      );
    });

    it("refuses a hostname that resolves to a private address", async () => {
      expect(
        await getWebhookEndpointUrlRefusal("https://intranet.example.com/", {
          ...deployment,
          lookupAddresses: resolvingTo("10.0.0.5"),
        }),
      ).toBe("privateAddress");
    });

    it("refuses a hostname when only one of its addresses is blocked", async () => {
      expect(
        await getWebhookEndpointUrlRefusal("https://mixed.example.com/", {
          ...deployment,
          lookupAddresses: resolvingTo("93.184.216.34", "::1"),
        }),
      ).toBe("privateAddress");
    });

    it("refuses localhost", async () => {
      const lookupAddresses = resolvingTo("127.0.0.1", "::1");
      expect(
        await getWebhookEndpointUrlRefusal("https://localhost:3000/hook", {
          ...deployment,
          lookupAddresses,
        }),
      ).toBe("privateAddress");
      expect(lookupAddresses).toHaveBeenCalledWith("localhost");
    });

    it("accepts a hostname whose DNS lookup fails", async () => {
      expect(
        await getWebhookEndpointUrlRefusal("https://not-yet.example.com/", {
          ...deployment,
          lookupAddresses: vi.fn(async () => {
            throw Object.assign(new Error("getaddrinfo ENOTFOUND"), {
              code: "ENOTFOUND",
            });
          }),
        }),
      ).toBeNull();
    });

    it("accepts a hostname whose DNS lookup times out", async () => {
      vi.useFakeTimers();
      const refusal = getWebhookEndpointUrlRefusal(
        "https://slow.example.com/",
        {
          ...deployment,
          lookupAddresses: () => new Promise<string[]>(() => {}),
        },
      );
      await vi.advanceTimersByTimeAsync(WEBHOOK_URL_DNS_TIMEOUT_MS);
      expect(await refusal).toBeNull();
    });
  });

  it("requires HTTPS on the cloud", async () => {
    expect(
      await getWebhookEndpointUrlRefusal("http://hooks.example.com/", cloud),
    ).toBe("httpsRequired");
  });

  it("accepts HTTP on a self-hosted instance", async () => {
    expect(
      await getWebhookEndpointUrlRefusal(
        "http://hooks.example.com/",
        selfHosted,
      ),
    ).toBeNull();
  });

  it("accepts an allowed private range on a self-hosted instance", async () => {
    const allowedRanges = parseWebhookAllowedIpRanges(
      "10.0.0.0/8,127.0.0.1/32",
    ).ranges;
    const deployment = { ...selfHosted, allowedRanges };

    expect(
      await getWebhookEndpointUrlRefusal(
        "http://10.1.2.3:9000/hook",
        deployment,
      ),
    ).toBeNull();
    expect(
      await getWebhookEndpointUrlRefusal("http://receiver.internal/hook", {
        ...deployment,
        lookupAddresses: resolvingTo("10.1.2.3"),
      }),
    ).toBeNull();
    expect(
      await getWebhookEndpointUrlRefusal("http://localhost:4000/hook", {
        ...deployment,
        lookupAddresses: resolvingTo("127.0.0.1"),
      }),
    ).toBeNull();
  });

  it("ignores the allowed ranges on the cloud", async () => {
    const allowedRanges = parseWebhookAllowedIpRanges("10.0.0.0/8").ranges;
    expect(
      await getWebhookEndpointUrlRefusal("https://10.1.2.3/hook", {
        ...cloud,
        allowedRanges,
      }),
    ).toBe("privateAddress");
  });

  it("refuses link-local on a self-hosted instance even when listed", async () => {
    const allowedRanges = parseWebhookAllowedIpRanges("169.254.0.0/16").ranges;
    expect(
      await getWebhookEndpointUrlRefusal("http://169.254.169.254/", {
        ...selfHosted,
        allowedRanges,
      }),
    ).toBe("privateAddress");
  });
});
