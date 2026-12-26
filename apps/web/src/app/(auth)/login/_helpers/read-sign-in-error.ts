type SignInError =
  | { kind: "unverified-email" }
  | { kind: "message"; message: string };

const SIGN_IN_FAILED = "Sign in failed. Please try again.";

/**
 * What the form shows when Better Auth's client refuses a sign-in, in the
 * words the server's sign-in path uses, so both read the same.
 */
export function readSignInError({
  code,
  status,
}: {
  code?: string;
  status?: number;
}): SignInError {
  // Better Auth's limiter answers with a status and no code. Its window for a
  // sign-in is one minute.
  if (status === 429) {
    return {
      kind: "message",
      message: "Too many attempts. Try again in 1 minute.",
    };
  }

  switch (code) {
    case "EMAIL_NOT_VERIFIED":
      return { kind: "unverified-email" };
    case "INVALID_EMAIL_OR_PASSWORD":
      return { kind: "message", message: "Invalid email or password" };
    default:
      return { kind: "message", message: SIGN_IN_FAILED };
  }
}

/** The same, for the server's sign-in path through tRPC. */
export function readServerSignInError({
  code,
  message,
}: {
  code?: string;
  message: string;
}): SignInError {
  // PRECONDITION_FAILED is reserved by the sign-in service for an unverified
  // email, so the branch never reads the copy.
  if (code === "PRECONDITION_FAILED") return { kind: "unverified-email" };
  return {
    kind: "message",
    message: message === "" ? SIGN_IN_FAILED : message,
  };
}
