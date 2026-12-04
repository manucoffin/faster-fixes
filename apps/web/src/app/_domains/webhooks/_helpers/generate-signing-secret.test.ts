import { describe, expect, it } from "vitest";

import { generateSigningSecret } from "./generate-signing-secret";

describe("generateSigningSecret", () => {
  it("prefixes the secret with whsec_", () => {
    expect(generateSigningSecret()).toMatch(/^whsec_/);
  });

  it("encodes 32 bytes in base64 after the prefix", () => {
    const encoded = generateSigningSecret().slice("whsec_".length);

    expect(Buffer.from(encoded, "base64")).toHaveLength(32);
    expect(Buffer.from(encoded, "base64").toString("base64")).toBe(encoded);
  });

  it("generates a different secret each time", () => {
    expect(generateSigningSecret()).not.toBe(generateSigningSecret());
  });
});
