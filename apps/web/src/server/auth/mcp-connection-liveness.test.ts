import { describe, expect, it } from "vitest";

import { isMcpConnectionLive } from "./mcp-connection-liveness";

const NOW = new Date("2026-12-17T12:00:00Z");
const TOMORROW = new Date("2026-12-18T12:00:00Z");
const YESTERDAY = new Date("2026-12-16T12:00:00Z");

describe("isMcpConnectionLive", () => {
  it("is live with one refresh token neither revoked nor expired", () => {
    expect(
      isMcpConnectionLive(
        [
          { revoked: YESTERDAY, expiresAt: TOMORROW },
          { revoked: null, expiresAt: TOMORROW },
        ],
        NOW,
      ),
    ).toBe(true);
  });

  it.each([
    ["no refresh token", []],
    ["only revoked ones", [{ revoked: YESTERDAY, expiresAt: TOMORROW }]],
    ["only expired ones", [{ revoked: null, expiresAt: YESTERDAY }]],
    ["one expiring right now", [{ revoked: null, expiresAt: NOW }]],
  ])("is over with %s", (_case, refreshTokens) => {
    expect(isMcpConnectionLive(refreshTokens, NOW)).toBe(false);
  });
});
