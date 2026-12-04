import { describe, expect, it } from "vitest";
import {
  isWebhookDestinationAllowed,
  parseWebhookAllowedIpRanges,
} from "./webhook-allowed-ip-ranges";

const noRanges = { isCloud: false, allowedRanges: [] };

function selfHostedWith(value: string) {
  return {
    isCloud: false,
    allowedRanges: parseWebhookAllowedIpRanges(value).ranges,
  };
}

describe("parseWebhookAllowedIpRanges", () => {
  it("returns no range for an unset or empty variable", () => {
    expect(parseWebhookAllowedIpRanges(undefined)).toEqual({
      ranges: [],
      invalidEntries: [],
    });
    expect(parseWebhookAllowedIpRanges("  ").ranges).toEqual([]);
  });

  it("reads ranges separated by commas or whitespace", () => {
    const { ranges, invalidEntries } = parseWebhookAllowedIpRanges(
      "10.0.0.0/8, 192.168.1.0/24 fd00::/8",
    );
    expect(
      ranges.map(([network, prefix]) => `${network.toString()}/${prefix}`),
    ).toEqual(["10.0.0.0/8", "192.168.1.0/24", "fd00::/8"]);
    expect(invalidEntries).toEqual([]);
  });

  it("sets an invalid entry apart without dropping the valid ones", () => {
    const { ranges, invalidEntries } = parseWebhookAllowedIpRanges(
      "10.0.0.0/8,internal.example.com,10.0.0.1,300.0.0.0/8",
    );
    expect(ranges).toHaveLength(1);
    expect(invalidEntries).toEqual([
      "internal.example.com",
      "10.0.0.1",
      "300.0.0.0/8",
    ]);
  });
});

describe("isWebhookDestinationAllowed", () => {
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111"])(
    "allows the public unicast address %s",
    (address) => {
      expect(isWebhookDestinationAllowed(address, noRanges)).toBe(true);
    },
  );

  it.each([
    ["loopback", "127.0.0.1"],
    ["IPv6 loopback", "::1"],
    ["RFC 1918", "10.1.2.3"],
    ["RFC 1918", "172.16.0.1"],
    ["RFC 1918", "192.168.0.1"],
    ["link-local", "169.254.169.254"],
    ["IPv6 link-local", "fe80::1"],
    ["CGNAT", "100.64.0.1"],
    ["multicast", "224.0.0.1"],
    ["reserved", "240.0.0.1"],
    ["documentation", "192.0.2.1"],
    ["unspecified", "0.0.0.0"],
    ["IPv6 unspecified", "::"],
    ["ULA", "fd12:3456::1"],
    ["IPv4-mapped loopback", "::ffff:127.0.0.1"],
    ["IPv4-mapped private", "::ffff:10.0.0.1"],
    ["NAT64", "64:ff9b::a00:1"],
    ["6to4", "2002:7f00:1::"],
    ["IPv4-compatible loopback", "::7f00:1"],
    ["IPv4-compatible public", "::808:808"],
  ])("refuses a %s address (%s)", (_, address) => {
    expect(isWebhookDestinationAllowed(address, noRanges)).toBe(false);
  });

  it("refuses something that is not an IP address", () => {
    expect(isWebhookDestinationAllowed("example.com", noRanges)).toBe(false);
  });

  it("allows an address inside a range the operator allowed", () => {
    const policy = selfHostedWith("10.0.0.0/8,127.0.0.1/32,fd00::/8");
    expect(isWebhookDestinationAllowed("10.20.30.40", policy)).toBe(true);
    expect(isWebhookDestinationAllowed("127.0.0.1", policy)).toBe(true);
    expect(isWebhookDestinationAllowed("fd00::1", policy)).toBe(true);
    expect(isWebhookDestinationAllowed("192.168.0.1", policy)).toBe(false);
  });

  it("matches an IPv4-mapped address against an IPv4 range", () => {
    const policy = selfHostedWith("10.0.0.0/8");
    expect(isWebhookDestinationAllowed("::ffff:10.0.0.1", policy)).toBe(true);
  });

  it("ignores the operator's ranges on the cloud", () => {
    const policy = { ...selfHostedWith("10.0.0.0/8"), isCloud: true };
    expect(isWebhookDestinationAllowed("10.20.30.40", policy)).toBe(false);
  });

  it("refuses link-local even when listed", () => {
    const policy = selfHostedWith("169.254.0.0/16,fe80::/10,0.0.0.0/0,::/0");
    expect(isWebhookDestinationAllowed("169.254.169.254", policy)).toBe(false);
    expect(isWebhookDestinationAllowed("fe80::1", policy)).toBe(false);
    expect(isWebhookDestinationAllowed("::ffff:169.254.169.254", policy)).toBe(
      false,
    );
  });

  it("refuses link-local carried by NAT64 or 6to4 even when the wrapper is listed", () => {
    const policy = selfHostedWith("64:ff9b::/96,2002::/16,::/96");
    expect(isWebhookDestinationAllowed("64:ff9b::a9fe:a9fe", policy)).toBe(
      false,
    );
    expect(isWebhookDestinationAllowed("2002:a9fe:a9fe::1", policy)).toBe(
      false,
    );
    expect(isWebhookDestinationAllowed("::a9fe:a9fe", policy)).toBe(false);
  });

  it("matches the IPv4 address a NAT64 or 6to4 form carries against an IPv4 range", () => {
    const policy = selfHostedWith("10.0.0.0/8");
    expect(isWebhookDestinationAllowed("64:ff9b::a00:1", policy)).toBe(true);
    expect(isWebhookDestinationAllowed("2002:a00:1::", policy)).toBe(true);
  });

  it("is not widened by an invalid entry", () => {
    const policy = selfHostedWith("not-a-range");
    expect(isWebhookDestinationAllowed("10.0.0.1", policy)).toBe(false);
  });
});
