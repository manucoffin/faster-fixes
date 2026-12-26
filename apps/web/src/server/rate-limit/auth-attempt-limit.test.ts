import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rateLimitRows } from "./rate-limit-test-doubles";

vi.mock("@workspace/db", async () => {
  const { fakeRateLimitDb } = await import("./rate-limit-test-doubles");
  return { prisma: fakeRateLimitDb };
});

const { chargeAuthAttempt } = await import("./auth-attempt-limit");

const NOW = new Date("2026-12-15T10:00:00.000Z");
const MINUTE = 60_000;

function from(address: string | null) {
  return new Headers(address ? { "x-forwarded-for": address } : {});
}

async function signInTimes(
  count: number,
  { address, email }: { address: string | null; email: string },
) {
  let last = null;
  for (let index = 0; index < count; index += 1) {
    last = await chargeAuthAttempt("sign-in", {
      headers: from(address),
      email,
    });
  }
  return last;
}

/** One sign-in to `email` from each of `count` addresses. */
async function signInFromAddresses(count: number, email: string) {
  const results = [];
  for (let index = 0; index < count; index += 1) {
    results.push(
      await chargeAuthAttempt("sign-in", {
        headers: from(`203.0.113.${index + 1}`),
        email,
      }),
    );
  }
  return results;
}

beforeEach(() => {
  rateLimitRows.clear();
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-of-at-least-32-characters");
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("An auth attempt is counted per caller address", () => {
  it("allows five sign-ins a minute and refuses the sixth", async () => {
    const caller = { address: "203.0.113.7", email: "ada@example.com" };

    expect(await signInTimes(5, caller)).toMatchObject({ allowed: true });
    expect(await signInTimes(1, caller)).toMatchObject({
      allowed: false,
      retryAfterSeconds: 60,
    });
  });

  it("allows the caller again once the minute has passed", async () => {
    const caller = { address: "203.0.113.7", email: "ada@example.com" };
    await signInTimes(6, caller);

    vi.setSystemTime(NOW.getTime() + MINUTE + 1);

    expect(await signInTimes(1, caller)).toMatchObject({ allowed: true });
  });

  it("leaves another address its own count", async () => {
    await signInTimes(6, { address: "203.0.113.7", email: "ada@example.com" });

    expect(
      await signInTimes(1, {
        address: "203.0.113.8",
        email: "grace@example.com",
      }),
    ).toMatchObject({ allowed: true });
  });

  it("counts callers no header names together", async () => {
    await signInTimes(5, { address: null, email: "ada@example.com" });

    expect(
      await signInTimes(1, { address: null, email: "grace@example.com" }),
    ).toMatchObject({ allowed: false });
  });

  it("counts each kind of attempt apart", async () => {
    await signInTimes(6, { address: "203.0.113.7", email: "ada@example.com" });

    expect(
      await chargeAuthAttempt("sign-up", { headers: from("203.0.113.7") }),
    ).toMatchObject({ allowed: true });
  });

  it("refuses the fourth request for an email in a minute", async () => {
    const headers = from("203.0.113.7");
    for (let index = 0; index < 3; index += 1) {
      await chargeAuthAttempt("email", { headers });
    }

    expect(await chargeAuthAttempt("email", { headers })).toMatchObject({
      allowed: false,
    });
  });
});

describe("A sign-in is also counted per email address", () => {
  it("refuses the eleventh sign-in to one email address, whatever the caller's address", async () => {
    const results = await signInFromAddresses(11, "ada@example.com");

    expect(results.map((result) => result.allowed)).toEqual([
      ...Array<boolean>(10).fill(true),
      false,
    ]);
    expect(results.at(-1)).toMatchObject({ retryAfterSeconds: 900 });
  });

  it("reads the email address without its case or surrounding spaces", async () => {
    await signInFromAddresses(10, "ada@example.com");

    expect(
      await signInTimes(1, {
        address: "198.51.100.1",
        email: " Ada@Example.com ",
      }),
    ).toMatchObject({ allowed: false });
  });

  it("leaves another email address its own count", async () => {
    await signInFromAddresses(11, "ada@example.com");

    expect(
      await signInTimes(1, {
        address: "198.51.100.1",
        email: "grace@example.com",
      }),
    ).toMatchObject({ allowed: true });
  });

  it("does not charge the email address for an attempt the caller's address refuses", async () => {
    // Twenty sign-ins from one address: five pass, fifteen are refused.
    await signInTimes(20, { address: "203.0.113.7", email: "ada@example.com" });

    const fromElsewhere = await signInFromAddresses(5, "ada@example.com");

    expect(fromElsewhere.every((result) => result.allowed)).toBe(true);
  });

  it("does not count a sign-up per email address", async () => {
    const results = [];
    for (let index = 0; index < 11; index += 1) {
      results.push(
        await chargeAuthAttempt("sign-up", {
          headers: from(`203.0.113.${index + 1}`),
          email: "ada@example.com",
        }),
      );
    }

    expect(results.every((result) => result.allowed)).toBe(true);
  });
});

describe("The stored counters", () => {
  it("hold neither the address nor the email address in clear", async () => {
    await signInTimes(1, { address: "203.0.113.7", email: "ada@example.com" });

    const keys = [...rateLimitRows.keys()].join("\n");
    expect(rateLimitRows.size).toBe(2);
    expect(keys).not.toContain("203.0.113.7");
    expect(keys).not.toContain("ada@example.com");
  });
});
