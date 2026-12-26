import {
  type AuthAttempt,
  chargeAuthAttempt,
} from "@/server/rate-limit/auth-attempt-limit";
import {
  checkRateLimit,
  type RateLimitResult,
} from "@/server/rate-limit/check-rate-limit";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { middleware } from "../trpc";

const InputWithEmailSchema = z.object({ email: z.string() });

// The forms render a mutation's message as it comes, so it is final copy.
function tooManyAttemptsError({ retryAfterSeconds }: RateLimitResult) {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return new TRPCError({
    code: "TOO_MANY_REQUESTS",
    message: `Too many attempts. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`,
  });
}

/**
 * Counts a public auth procedure per caller. A server-side `auth.api.*` call
 * never reaches Better Auth's own limiter, which only counts requests to
 * `/api/auth`, so the procedure making one carries this. Placed after
 * `.input()`, it reads the email address a sign-in names.
 */
export function limitAuthAttempt(attempt: AuthAttempt) {
  return middleware(async ({ ctx, input, next }) => {
    const withEmail = InputWithEmailSchema.safeParse(input);
    const result = await chargeAuthAttempt(attempt, {
      headers: ctx.headers,
      email: withEmail.success ? withEmail.data.email : undefined,
    });
    if (!result.allowed) throw tooManyAttemptsError(result);

    return next();
  });
}

/**
 * Counts, per User, a procedure that checks the User's current password.
 * Goes on a `protectedProcedure`.
 */
export const limitCurrentPasswordAttempt = middleware(async ({ ctx, next }) => {
  const userId = ctx.session?.user.id;
  if (!userId) throw new TRPCError({ code: "UNAUTHORIZED" });

  const result = await checkRateLimit(userId, "auth:current-password");
  if (!result.allowed) throw tooManyAttemptsError(result);

  return next();
});
