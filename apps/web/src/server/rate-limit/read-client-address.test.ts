import { describe, expect, it } from "vitest";

import { readClientAddress } from "./read-client-address";

function headers(entries: Record<string, string>) {
  return new Headers(entries);
}

describe("readClientAddress", () => {
  it("reads the first address of X-Forwarded-For", () => {
    expect(
      readClientAddress(
        headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1, 10.0.0.2" }),
      ),
    ).toBe("203.0.113.7");
  });

  it("falls back to X-Real-IP", () => {
    expect(readClientAddress(headers({ "x-real-ip": "198.51.100.4" }))).toBe(
      "198.51.100.4",
    );
  });

  it("prefers X-Forwarded-For over X-Real-IP", () => {
    expect(
      readClientAddress(
        headers({
          "x-forwarded-for": "203.0.113.7",
          "x-real-ip": "198.51.100.4",
        }),
      ),
    ).toBe("203.0.113.7");
  });

  it("is null without an address", () => {
    expect(readClientAddress(headers({}))).toBeNull();
    expect(readClientAddress(headers({ "x-forwarded-for": " " }))).toBeNull();
    expect(
      readClientAddress(headers({ "x-forwarded-for": "unknown" })),
    ).toBeNull();
  });

  it("drops a port", () => {
    expect(
      readClientAddress(headers({ "x-forwarded-for": "203.0.113.7:443" })),
    ).toBe("203.0.113.7");
    expect(
      readClientAddress(headers({ "x-forwarded-for": "[2001:db8::1]:443" })),
    ).toBe("2001:db8:0:0::/64");
  });

  it("counts two addresses of one IPv6 /64 as one", () => {
    const first = readClientAddress(
      headers({ "x-forwarded-for": "2001:db8:abcd:12:1::1" }),
    );
    const second = readClientAddress(
      headers({ "x-forwarded-for": "2001:0DB8:ABCD:0012:ffff:ffff:ffff:fffe" }),
    );
    expect(first).toBe("2001:db8:abcd:12::/64");
    expect(second).toBe(first);
  });

  it("tells two IPv6 /64 apart", () => {
    expect(
      readClientAddress(headers({ "x-forwarded-for": "2001:db8:abcd:13::1" })),
    ).not.toBe(
      readClientAddress(headers({ "x-forwarded-for": "2001:db8:abcd:12::1" })),
    );
  });

  it("reads an IPv4-mapped IPv6 address as IPv4", () => {
    expect(
      readClientAddress(headers({ "x-forwarded-for": "::ffff:203.0.113.7" })),
    ).toBe("203.0.113.7");
  });
});
