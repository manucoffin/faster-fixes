import { describe, expect, it } from "vitest";
import { readServerSignInError, readSignInError } from "./read-sign-in-error";

describe("A refused sign-in reads the same on both paths", () => {
  it.each([
    [
      "an unverified email",
      { code: "EMAIL_NOT_VERIFIED" },
      {
        code: "PRECONDITION_FAILED",
        message: "Verify your email address before signing in.",
      },
    ],
    [
      "wrong credentials",
      { code: "INVALID_EMAIL_OR_PASSWORD" },
      { code: "BAD_REQUEST", message: "Invalid email or password" },
    ],
    [
      "a failure",
      { code: "INTERNAL_SERVER_ERROR" },
      { code: "INTERNAL_SERVER_ERROR", message: "" },
    ],
  ])("%s", (_case, inFlow, onServer) => {
    expect(readSignInError(inFlow)).toEqual(readServerSignInError(onServer));
  });

  it("falls back to the generic sentence for an error with no code", () => {
    expect(readSignInError({})).toEqual({
      kind: "message",
      message: "Sign in failed. Please try again.",
    });
  });
});
