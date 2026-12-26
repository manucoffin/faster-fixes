/**
 * What the sign-in pages show for the `error` code Better Auth puts on their
 * URL when a GitHub sign-in does not finish.
 */
export function readGitHubSignInError(code: string) {
  switch (code) {
    case "access_denied":
      return "GitHub sign-in was cancelled.";
    case "account_not_linked":
      return "An account already uses this email address. Sign in with your password, and check that the address is verified both here and on GitHub.";
    case "email_not_verified":
      return "Your GitHub email address is not verified. Open the verification link sent to it, then sign in again.";
    case "email_not_found":
      return "GitHub did not share an email address. Add one to your GitHub account, then try again.";
    case "BANNED_USER":
      return "This account is suspended. Contact support if you believe this is an error.";
    default:
      return "GitHub sign-in failed. Please try again.";
  }
}
