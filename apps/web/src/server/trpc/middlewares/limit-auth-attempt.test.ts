import { rateLimitRows } from "@/server/rate-limit/rate-limit-test-doubles";
import { TRPCError } from "@trpc/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Context } from "../context";

vi.mock("@workspace/db", async () => {
  const { fakeRateLimitDb } =
    await import("@/server/rate-limit/rate-limit-test-doubles");
  return { prisma: fakeRateLimitDb };
});

const { createCallerFactory, publicProcedure, router } =
  await import("../trpc");
const { limitAuthAttempt, limitCurrentPasswordAttempt } =
  await import("./limit-auth-attempt");

const testRouter = router({
  signIn: publicProcedure
    .input(z.object({ email: z.string(), password: z.string() }))
    .use(limitAuthAttempt("sign-in"))
    .mutation(() => "signed in"),
  resetPassword: publicProcedure
    .input(z.object({ token: z.string() }))
    .use(limitAuthAttempt("reset-password"))
    .mutation(() => "reset"),
  changePassword: publicProcedure
    .use(limitCurrentPasswordAttempt)
    .mutation(() => "changed"),
});

const createCaller = createCallerFactory(testRouter);

function callerFrom(address: string, userId?: string) {
  return createCaller({
    headers: new Headers({ "x-forwarded-for": address }),
    session: userId ? { user: { id: userId } } : null,
  } as Context);
}

async function catchError(call: Promise<unknown>) {
  try {
    await call;
  } catch (error) {
    return error;
  }
  return null;
}

const ADA = { email: "ada@example.com", password: "wrong" };

beforeEach(() => {
  rateLimitRows.clear();
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-of-at-least-32-characters");
  vi.useFakeTimers({
    now: new Date("2026-12-15T10:00:00.000Z"),
    toFake: ["Date"],
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("A public auth procedure is limited per caller", () => {
  it("runs the procedure up to the ceiling, then refuses with final copy", async () => {
    const caller = callerFrom("203.0.113.7");
    for (let index = 0; index < 5; index += 1) {
      expect(await caller.signIn(ADA)).toBe("signed in");
    }

    const error = await catchError(caller.signIn(ADA));

    expect(error).toBeInstanceOf(TRPCError);
    expect(error).toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "Too many attempts. Try again in 1 minute.",
    });
  });

  it("refuses a sign-in to an email address tried from too many addresses, and says how long", async () => {
    for (let index = 0; index < 10; index += 1) {
      await callerFrom(`203.0.113.${index + 1}`).signIn(ADA);
    }

    const error = await catchError(callerFrom("198.51.100.1").signIn(ADA));

    expect(error).toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "Too many attempts. Try again in 15 minutes.",
    });
  });

  it("limits a procedure whose input names no email address", async () => {
    const caller = callerFrom("203.0.113.7");
    for (let index = 0; index < 5; index += 1) {
      await caller.resetPassword({ token: "token" });
    }

    expect(
      await catchError(caller.resetPassword({ token: "token" })),
    ).toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });
});

describe("A current password check is limited per User", () => {
  it("refuses the fourth in a minute and leaves another User their own count", async () => {
    const ada = callerFrom("203.0.113.7", "user_ada");
    for (let index = 0; index < 3; index += 1) {
      await ada.changePassword();
    }

    expect(await catchError(ada.changePassword())).toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "Too many attempts. Try again in 1 minute.",
    });
    expect(await callerFrom("203.0.113.7", "user_grace").changePassword()).toBe(
      "changed",
    );
  });
});
